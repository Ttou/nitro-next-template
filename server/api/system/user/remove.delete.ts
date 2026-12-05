import { inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { getDb } from '~server/container/infra/db'
import { getXltInstance } from '~server/container/infra/xlt'
import { openAPIResponses } from '~server/lib/openapi'
import { requireCurrentUser } from '~server/modules/auth/context'
import { invalidateUserSnapshot, permission } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 批量软删除用户（不做引用校验） */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    permission(PermissionEnum.SYSTEM_USER_REMOVE),
    operLog({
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

    const oldRecords = await getDb()
      .select({ id: sysUser.id })
      .from(sysUser)
      .where(inArray(sysUser.id, ids))

    if (oldRecords.length === 0) {
      return
    }

    await getDb()
      .update(sysUser)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: requireCurrentUser().userName,
      })
      .where(inArray(sysUser.id, oldRecords.map(item => item.id)))

    // 软删不会让已签发的令牌自动失效，必须显式踢出全部在线会话
    await getXltInstance().stpLogic.logoutByLoginIds(oldRecords.map(item => item.id))

    oldRecords.forEach(item => invalidateUserSnapshot(item.id))
  },
})
