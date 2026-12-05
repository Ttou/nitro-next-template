import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { XltAuth } from '~server/container/infra/xlt'
import { createXltHttpContext } from '~server/container/modules/auth/http-context'
import { PasswordPolicyService } from '~server/container/modules/auth/password-policy'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { UserSnapshotService } from '~server/container/modules/auth/user-snapshot'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { bcryptCrypto, verifyBcrypt } from '~server/lib/hash'
import { openAPIResponses } from '~server/lib/openapi'
import { updateCurrentUserPasswordReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum } from '~shared/enums'

/** 校验旧密码与历史密码复用策略，改密后同步记录密码变更历史并踢掉其余会话 */
export default defineValidatedHandler({
  validate: {
    body: updateCurrentUserPasswordReqSchema(),
  },
  middleware: [
    OperLogService.operLog({
      title: '个人中心',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'CurrentUserController.updatePassword',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'CurrentUser_updatePassword',
      tags: ['CurrentUser'],
      summary: '更新当前用户密码',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const currentUser = resolve(RequestContext).requireCurrentUser()
    const { oldPassword, newPassword } = await event.req.json()

    const [oldRecord] = await resolve(Database).client.select().from(sysUser).where(and(
      eq(sysUser.id, currentUser.id),
      eq(sysUser.userName, currentUser.userName),
    )).limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR),
      })
    }

    const isMatch = await verifyBcrypt({
      password: oldPassword,
      hash: oldRecord.password,
    })

    if (!isMatch) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.PASSWORD_NOT_MATCH_ERROR),
      })
    }

    await resolve(PasswordPolicyService).assertNotReused(oldRecord, newPassword)

    const oldPasswordHash = oldRecord.password
    const password = await bcryptCrypto(newPassword)

    // 历史密码裁剪、新历史写入与密码更新必须原子完成，任一步失败整体回滚
    await resolve(Database).client.transaction(async (tx) => {
      await tx
        .update(sysUser)
        .set({
          password,
          passwordUpdatedAt: new Date(),
        })
        .where(eq(sysUser.id, oldRecord.id))

      await resolve(PasswordPolicyService).recordChange(tx, oldRecord.id, oldPasswordHash)
    })

    // 密码更新时间已变，快照里的 passwordExpired 必须立即刷新，否则本次会话仍会被判定过期
    resolve(UserSnapshotService).invalidate(oldRecord.id)

    // 旧密码可能已经泄露：除本次请求外的所有会话一律登出，当前会话保留
    const { stpLogic } = resolve(XltAuth).instance
    const currentToken = await stpLogic.getTokenValue(createXltHttpContext(event))
    const sessions = await stpLogic.getDeviceList(oldRecord.id)

    await Promise.all(sessions
      .filter(session => session.token !== currentToken)
      .map(session => stpLogic.logout(session.token)))
  },
})
