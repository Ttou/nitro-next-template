import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysDictData, sysDictType } from '~db/schema'
import { db } from '~server/compat/db'
import { systemDictCacheKey } from '~server/enums'
import { deleteAppCache } from '~server/runtime/cache'
import { requireCurrentUser } from '~server/runtime/context'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 删除字典类型并级联软删除其下字典数据，同时清除这些类型的缓存 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DICT_TYPE_REMOVE),
    operLog({
      title: '字典类型',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'SystemDictTypeController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictTypeController_remove',
      tags: ['SystemDictType'],
      summary: '删除字典类型',
      responses: {
        200: {
          description: '请求成功',
        },
      },
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()
    const updateBy = requireCurrentUser().userName
    const oldDictTypeRecords = await db
      .select({ id: sysDictType.id, dictType: sysDictType.dictType })
      .from(sysDictType)
      .where(and(
        inArray(sysDictType.id, ids),
        eq(sysDictType.isDelete, YesOrNoEnum.NO),
      ))

    if (oldDictTypeRecords.length === 0) {
      return
    }

    const dictTypes = oldDictTypeRecords.map(item => item.dictType)
    const dictTypeIds = oldDictTypeRecords.map(item => item.id)

    // 字典类型与其字典数据需在同一事务内删除，避免只删了一半
    await db.transaction(async (tx) => {
      await tx
        .update(sysDictType)
        .set({ isDelete: YesOrNoEnum.YES, updateBy })
        .where(inArray(sysDictType.id, dictTypeIds))

      await tx
        .update(sysDictData)
        .set({ isDelete: YesOrNoEnum.YES, updateBy })
        .where(and(
          inArray(sysDictData.dictType, dictTypes),
          eq(sysDictData.isDelete, YesOrNoEnum.NO),
        ))
    })

    await deleteAppCache(dictTypes.map(systemDictCacheKey))
  },
})
