import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { resolve } from '~server/container'
import { ErrorEnum } from '~server/core/constants/enums'
import { Database } from '~server/core/database'
import { XltAuth } from '~server/core/xlt'
import { openAPIResponses } from '~server/lib/openapi'
import { PasswordPolicyService } from '~server/modules/auth/password-policy'
import { resetPasswordReqSchema, resetPasswordResSchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'

/**
 * 重置密码
 *
 * 临时令牌由存储层原子消费，重复提交会直接失效；成功后踢掉全部在线会话。
 */
export default defineValidatedHandler({
  validate: {
    body: resetPasswordReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'Auth_resetPassword',
      tags: ['Auth'],
      summary: '重置密码',
      responses: openAPIResponses(resetPasswordResSchema()),
    },
  },
  async handler(event) {
    const dto = await event.req.json()
    const { stpLogic } = resolve(XltAuth).instance
    const loginId = await stpLogic.consumeTempToken(dto.token)

    if (!loginId) {
      throw new HTTPError({
        status: 400,
        message: '重置链接已失效或已使用，请重新发起',
      })
    }

    const [user] = await resolve(Database).client.select().from(sysUser).where(and(
      eq(sysUser.id, loginId),
      eq(sysUser.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (!user) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR),
      })
    }

    await resolve(PasswordPolicyService).changePassword({
      user,
      newPassword: dto.newPassword,
    })

    // 密码已变更，登出该账号全部设备的在线会话
    await stpLogic.logoutByLoginId(loginId)

    return {
      message: '密码重置成功，请重新登录',
    }
  },
})
