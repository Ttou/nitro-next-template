import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { db } from '~server/infra/db'
import { bcryptCrypto, verifyBcrypt } from '~server/infra/hash'
import { requireCurrentUser } from '~server/modules/auth/context'
import { invalidateUserSnapshot, requireLogin } from '~server/modules/auth/guards'
import { assertPasswordNotReused, recordPasswordChange } from '~server/modules/auth/password-policy'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
import { updateCurrentUserPasswordReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum } from '~shared/enums'

/** 校验旧密码与历史密码复用策略，改密后同步记录密码变更历史 */
export default defineValidatedHandler({
  validate: {
    body: updateCurrentUserPasswordReqSchema(),
  },
  middleware: [
    requireLogin(),
    operLog({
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
    const currentUser = requireCurrentUser()
    const { oldPassword, newPassword } = await event.req.json()

    const [oldRecord] = await db
      .select()
      .from(sysUser)
      .where(and(
        eq(sysUser.id, currentUser.id),
        eq(sysUser.userName, currentUser.userName),
      ))
      .limit(1)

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

    await assertPasswordNotReused(oldRecord, newPassword)

    const oldPasswordHash = oldRecord.password
    const password = await bcryptCrypto(newPassword)

    // 历史密码裁剪、新历史写入与密码更新必须原子完成，任一步失败整体回滚
    await db.transaction(async (tx) => {
      await tx
        .update(sysUser)
        .set({
          password,
          passwordUpdatedAt: new Date(),
        })
        .where(eq(sysUser.id, oldRecord.id))

      await recordPasswordChange(tx, oldRecord.id, oldPasswordHash)
    })

    // 密码更新时间已变，快照里的 passwordExpired 必须立即刷新，否则本次会话仍会被判定过期
    invalidateUserSnapshot(oldRecord.id)
  },
})
