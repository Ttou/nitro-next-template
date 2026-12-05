import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { XltAuth } from '~server/container/infra/xlt'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { DataScopeService } from '~server/container/modules/auth/data-scope'
import { PasswordPolicyService } from '~server/container/modules/auth/password-policy'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { UserSnapshotService } from '~server/container/modules/auth/user-snapshot'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { bcryptCrypto } from '~server/lib/hash'
import { openAPIResponses } from '~server/lib/openapi'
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
    AuthGuard.permission(PermissionEnum.SYSTEM_USER_RESET_PASSWORD),
    OperLogService.operLog({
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

    const [oldRecord] = await resolve(Database).client.select().from(sysUser).where(and(
      eq(sysUser.id, id),
      eq(sysUser.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR),
      })
    }

    // 重置密码属于高危写操作，目标账号必须在当前数据范围内
    await resolve(DataScopeService).assertUserAccessible(id)

    await resolve(PasswordPolicyService).assertNotReused(oldRecord, password)

    const oldPasswordHash = oldRecord.password
    const hashedPassword = await bcryptCrypto(password)
    const updateBy = resolve(RequestContext).requireCurrentUser().userName

    // 历史密码裁剪、新历史写入与密码更新必须原子完成，任一步失败整体回滚
    await resolve(Database).client.transaction(async (tx) => {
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

      await resolve(PasswordPolicyService).recordChange(tx, id, oldPasswordHash)
    })

    if (resolve(RequestContext).requireCurrentUser().id !== id) {
      await resolve(XltAuth).instance.stpLogic.logoutByLoginId(id)
    }

    resolve(UserSnapshotService).invalidate(id)
  },
})
