import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { XltAuth } from '~server/container/infra/xlt'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { DataScopeService } from '~server/container/modules/auth/data-scope'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { UserSnapshotService } from '~server/container/modules/auth/user-snapshot'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { softDeleteKey } from '~server/lib/soft-delete'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 批量软删除用户（不做引用校验） */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_USER_REMOVE),
    OperLogService.operLog({
      title: '用户管理',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'SystemUserController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemUser_remove',
      tags: ['SystemUser'],
      summary: '删除系统用户',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()

    const oldRecords = await resolve(Database).client.select({ id: sysUser.id }).from(sysUser).where(and(
      inArray(sysUser.id, ids),
      eq(sysUser.isDelete, YesOrNoEnum.NO),
    ))

    if (oldRecords.length === 0) {
      return
    }

    // 删除同样受数据范围约束：范围外的账号一律拒绝
    const dataScope = resolve(DataScopeService)
    for (const record of oldRecords) {
      await dataScope.assertUserAccessible(record.id)
    }

    await resolve(Database).client.update(sysUser).set({
      isDelete: YesOrNoEnum.YES,
      // 唯一索引含 is_delete，软删行会占住 (key, '1')，不改写则同名账号第二次软删必然冲突
      userName: softDeleteKey(sysUser.userName, sysUser.id),
      email: softDeleteKey(sysUser.email, sysUser.id),
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(and(
      inArray(sysUser.id, oldRecords.map(item => item.id)),
      eq(sysUser.isDelete, YesOrNoEnum.NO),
    ))

    // 软删不会让已签发的令牌自动失效，必须显式踢出全部在线会话
    await resolve(XltAuth).instance.stpLogic.logoutByLoginIds(oldRecords.map(item => item.id))

    oldRecords.forEach(item => resolve(UserSnapshotService).invalidate(item.id))
  },
})
