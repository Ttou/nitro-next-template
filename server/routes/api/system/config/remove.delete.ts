import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { db } from '~server/compat/db'
import { systemConfigCacheKey } from '~server/enums'
import { deleteAppCache } from '~server/runtime/cache'
import { requireCurrentUser } from '~server/runtime/context'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 批量软删除非内置配置，并清除这些 configKey 的缓存 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_CONFIG_REMOVE),
    operLog({
      title: '配置管理',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'SystemConfigController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemConfigController_remove',
      tags: ['SystemConfig'],
      summary: '删除系统配置',
      responses: {
        200: {
          description: '请求成功',
        },
      },
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()
    const oldRecords = await db
      .select({ id: sysConfig.id, configKey: sysConfig.configKey })
      .from(sysConfig)
      .where(and(
        inArray(sysConfig.id, ids),
        eq(sysConfig.isBuiltin, YesOrNoEnum.NO),
        eq(sysConfig.isDelete, YesOrNoEnum.NO),
      ))

    if (oldRecords.length === 0) {
      return
    }

    await db
      .update(sysConfig)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: requireCurrentUser().userName,
      })
      .where(inArray(sysConfig.id, oldRecords.map(item => item.id)))

    await deleteAppCache(oldRecords.map(item => systemConfigCacheKey(item.configKey)))
  },
})
