import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { getXltInstance } from '~server/compat/auth'
import { db } from '~server/compat/db'
import { verifyBcrypt } from '~server/compat/hash'
import { ErrorEnum } from '~server/enums'
import { assertIpNotBlocked, assertNotLocked, clearFailure, decryptPassword, getClientIp, isCaptchaEnabled, recordFailure, verifyCaptcha } from '~server/runtime/auth'
import { loginLog } from '~server/runtime/login-log'
import { loginReqSchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'

/**
 * 账号登录
 *
 * 先校验账号锁定与 IP 频率，按配置校验图形验证码；密码校验失败会计入失败次数，
 * 达到阈值后锁定账号或封禁 IP，登录成功后签发令牌并清除失败计数。
 */
export default defineValidatedHandler({
  validate: {
    body: loginReqSchema(),
  },
  middleware: [
    loginLog(),
  ],
  meta: {
    openAPI: {
      operationId: 'AuthController_login',
      tags: ['Auth'],
      summary: '登录',
      responses: {
        200: {
          description: '请求成功，返回登录令牌',
          content: {
            'application/json': {
              schema: { type: 'string' },
            },
          },
        },
      },
    },
  },
  async handler(event) {
    const dto = await event.req.json()
    const ip = getClientIp(event)

    await assertNotLocked(dto.userName)
    await assertIpNotBlocked(ip)

    if (await isCaptchaEnabled()) {
      await verifyCaptcha(dto.captchaId, dto.captchaValue)
    }

    const [oldRecord] = await db
      .select()
      .from(sysUser)
      .where(and(
        eq(sysUser.userName, dto.userName),
        eq(sysUser.isAvailable, YesOrNoEnum.YES),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      await recordFailure(dto.userName, ip)
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR),
      })
    }

    const isMatch = await verifyBcrypt({
      password: decryptPassword(dto.password),
      hash: oldRecord.password,
    })

    if (!isMatch) {
      await recordFailure(dto.userName, ip)
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.ACCOUNT_OR_PASSWORD_ERROR),
      })
    }

    if (oldRecord.isEmailVerified !== YesOrNoEnum.YES) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.EMAIL_NOT_VERIFIED_ERROR),
      })
    }

    await clearFailure(dto.userName)

    return await getXltInstance().stpLogic.login(oldRecord.id)
  },
})
