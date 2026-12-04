import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { systemConfigCacheKey } from '~server/constants/enums'
import { getDb } from '~server/infra/providers/db'
import { openAPIResponses } from '~server/lib/openapi'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { deleteAppCache } from '~server/modules/system/cache'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 批量软删除非内置配置，并清除这些 configKey 的缓存 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    permission(PermissionEnum.SYSTEM_CONFIG_REMOVE),
    operLog({
      title: '配置管理',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'SystemConfigController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemConfig_remove',
      tags: ['SystemConfig'],
      summary: '删除系统配置',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()
    const oldRecords = await getDb()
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

    await getDb()
      .update(sysConfig)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: requireCurrentUser().userName,
      })
      .where(inArray(sysConfig.id, oldRecords.map(item => item.id)))

    await deleteAppCache(oldRecords.map(item => systemConfigCacheKey(item.configKey)))
  },
})
