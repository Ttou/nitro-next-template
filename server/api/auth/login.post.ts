import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { XltAuth } from '~server/container/infra/xlt'
import { AuthSecurityService } from '~server/container/modules/auth/auth-security'
import { LoginLogService } from '~server/container/modules/log/login-log'
import { getClientIp } from '~server/lib/client-ip'
import { bcryptCrypto, verifyBcrypt } from '~server/lib/hash'
import { openAPIResponses } from '~server/lib/openapi'
import { loginReqSchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'
import { generateId } from '~shared/utils'

/**
 * 账号不存在时用来凑一次等成本校验的哈希
 *
 * 只算一次并复用：没有它，「账号不存在」会立刻返回而「密码错误」要等 bcrypt，
 * 响应耗时差就足以把接口当账号枚举器用。
 */
let dummyHash: Promise<string> | undefined

function getDummyHash(): Promise<string> {
  dummyHash ??= bcryptCrypto(generateId())
  return dummyHash
}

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
    LoginLogService.loginLog(),
  ],
  meta: {
    openAPI: {
      operationId: 'Auth_login',
      tags: ['Auth'],
      summary: '登录',
      responses: openAPIResponses({ type: 'string' }, { description: '请求成功，返回登录令牌' }),
    },
  },
  async handler(event) {
    const dto = await event.req.json()
    const ip = getClientIp(event)

    await resolve(AuthSecurityService).assertNotLocked(dto.userName)
    await resolve(AuthSecurityService).assertIpNotBlocked(ip)

    if (await resolve(AuthSecurityService).isCaptchaEnabled()) {
      await resolve(AuthSecurityService).verifyCaptcha(dto.captchaId, dto.captchaValue, ip)
    }

    const [oldRecord] = await resolve(Database).client.select().from(sysUser).where(and(
      eq(sysUser.userName, dto.userName),
      eq(sysUser.isAvailable, YesOrNoEnum.YES),
      eq(sysUser.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    // 账号不存在与密码错误必须返回同一提示、且耗时相当，否则接口就成了账号枚举器
    const isMatch = await verifyBcrypt({
      password: resolve(AuthSecurityService).decryptPassword(dto.password),
      hash: oldRecord?.password ?? await getDummyHash(),
    })

    if (!oldRecord || !isMatch) {
      await resolve(AuthSecurityService).recordFailure(dto.userName, ip)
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

    await resolve(AuthSecurityService).clearFailure(dto.userName, ip)

    return await resolve(XltAuth).instance.stpLogic.login(oldRecord.id)
  },
})
