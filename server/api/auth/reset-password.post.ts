import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { XltAuth } from '~server/container/infra/xlt'
import { PasswordPolicyService } from '~server/container/modules/auth/password-policy'
import { bcryptCrypto } from '~server/lib/hash'
import { openAPIResponses } from '~server/lib/openapi'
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

    await resolve(PasswordPolicyService).assertNotReused(user, dto.newPassword)

    const oldPasswordHash = user.password
    const password = await bcryptCrypto(dto.newPassword)

    // 历史密码裁剪、新历史写入与密码更新必须原子完成，任一步失败整体回滚
    await resolve(Database).client.transaction(async (tx) => {
      await tx
        .update(sysUser)
        .set({
          password,
          passwordUpdatedAt: new Date(),
        })
        .where(eq(sysUser.id, loginId))

      await resolve(PasswordPolicyService).recordChange(tx, loginId, oldPasswordHash)
    })

    // 密码已变更，登出该账号全部设备的在线会话
    await stpLogic.logoutByLoginId(loginId)

    return {
      message: '密码重置成功，请重新登录',
    }
  },
})
