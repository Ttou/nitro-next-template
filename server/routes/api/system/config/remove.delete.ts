import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { systemConfigCacheKey } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { CacheService } from '~server/container/modules/system/cache'
import { openAPIResponses } from '~server/lib/openapi'
import { softDeleteKey } from '~server/lib/soft-delete'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 批量软删除非内置配置，并清除这些 configKey 的缓存 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_CONFIG_REMOVE),
    OperLogService.operLog({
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
    const oldRecords = await resolve(Database).client.select({ id: sysConfig.id, configKey: sysConfig.configKey }).from(sysConfig).where(and(
      inArray(sysConfig.id, ids),
      eq(sysConfig.isBuiltin, YesOrNoEnum.NO),
      eq(sysConfig.isDelete, YesOrNoEnum.NO),
    ))

    if (oldRecords.length === 0) {
      return
    }

    await resolve(Database).client.update(sysConfig).set({
      isDelete: YesOrNoEnum.YES,
      // 唯一索引含 is_delete，软删行会占住 (key, '1')，不改写则同一 configKey 第二次软删必然冲突
      configKey: softDeleteKey(sysConfig.configKey, sysConfig.id),
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(inArray(sysConfig.id, oldRecords.map(item => item.id)))

    await resolve(CacheService).delete(oldRecords.map(item => systemConfigCacheKey(item.configKey)))
  },
})
