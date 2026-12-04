import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { db } from '~server/infra/db'
import { bcryptCrypto } from '~server/infra/hash'
import { getXltInstance } from '~server/infra/xlt'
import { requireCurrentUser } from '~server/modules/auth/context'
import { invalidateUserSnapshot, permission, requireLogin } from '~server/modules/auth/guards'
import { assertPasswordNotReused, recordPasswordChange } from '~server/modules/auth/password-policy'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
import { resetSystemUserPasswordReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/**
 * 管理员重置用户密码
 *
 * 不需要旧密码，服务端重新 bcrypt 后写入；非本人操作时踢掉旧会话
 */
export default defineValidatedHandler({
  validate: {
    body: resetSystemUserPasswordReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_USER_RESET_PASSWORD),
    operLog({
      title: '用户管理',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'SystemUserController_resetPassword',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemUser_resetPassword',
      tags: ['SystemUser'],
      summary: '重置系统用户密码',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, password } = await event.req.json()

    const [oldRecord] = await db
      .select()
      .from(sysUser)
      .where(and(
        eq(sysUser.id, id),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR),
      })
    }

    await assertPasswordNotReused(oldRecord, password)

    const oldPasswordHash = oldRecord.password
    const hashedPassword = await bcryptCrypto(password)
    const updateBy = requireCurrentUser().userName

    // 历史密码裁剪、新历史写入与密码更新必须原子完成，任一步失败整体回滚
    await db.transaction(async (tx) => {
      await tx
        .update(sysUser)
        .set({
          password: hashedPassword,
          passwordUpdatedAt: new Date(),
          updateBy,
        })
        .where(and(
          eq(sysUser.id, id),
          eq(sysUser.isDelete, YesOrNoEnum.NO),
        ))

      await recordPasswordChange(tx, id, oldPasswordHash)
    })

    if (requireCurrentUser().id !== id) {
      await getXltInstance().stpLogic.logoutByLoginId(id)
    }

    invalidateUserSnapshot(id)
  },
})
