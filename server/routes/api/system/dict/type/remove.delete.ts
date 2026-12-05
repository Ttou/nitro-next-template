import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysDictData, sysDictType } from '~db/schema'
import { systemDictCacheKey } from '~server/constants/enums'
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

/** 删除字典类型并级联软删除其下字典数据，同时清除这些类型的缓存 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DICT_TYPE_REMOVE),
    OperLogService.operLog({
      title: '字典类型',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'SystemDictTypeController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictType_remove',
      tags: ['SystemDictType'],
      summary: '删除字典类型',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()
    const updateBy = resolve(RequestContext).requireCurrentUser().userName
    const oldDictTypeRecords = await resolve(Database).client.select({ id: sysDictType.id, dictType: sysDictType.dictType }).from(sysDictType).where(and(
      inArray(sysDictType.id, ids),
      eq(sysDictType.isDelete, YesOrNoEnum.NO),
    ))

    if (oldDictTypeRecords.length === 0) {
      return
    }

    const dictTypes = oldDictTypeRecords.map(item => item.dictType)
    const dictTypeIds = oldDictTypeRecords.map(item => item.id)

    // 字典类型与其字典数据需在同一事务内删除，避免只删了一半
    await resolve(Database).client.transaction(async (tx) => {
      await tx
        .update(sysDictType)
        // 唯一索引含 is_delete，软删行会占住 (key, '1')，不改写则同一 dictType 第二次软删必然冲突
        .set({
          isDelete: YesOrNoEnum.YES,
          dictType: softDeleteKey(sysDictType.dictType, sysDictType.id),
          updateBy,
        })
        .where(inArray(sysDictType.id, dictTypeIds))

      await tx
        .update(sysDictData)
        .set({
          isDelete: YesOrNoEnum.YES,
          dictValue: softDeleteKey(sysDictData.dictValue, sysDictData.id),
          updateBy,
        })
        .where(and(
          inArray(sysDictData.dictType, dictTypes),
          eq(sysDictData.isDelete, YesOrNoEnum.NO),
        ))
    })

    await resolve(CacheService).delete(dictTypes.map(systemDictCacheKey))
  },
})
