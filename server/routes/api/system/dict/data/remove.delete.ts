import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysDictData } from '~db/schema'
import { db } from '~server/compat/db'
import { systemDictCacheKey } from '~server/enums'
import { openAPIResponses } from '~server/openapi/schema'
import { deleteAppCache } from '~server/runtime/cache'
import { requireCurrentUser } from '~server/runtime/context'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 软删除字典项，并清除这些记录所属字典类型的缓存 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DICT_DATA_REMOVE),
    operLog({
      title: '字典数据',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'SystemDictDataController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictData_remove',
      tags: ['SystemDictData'],
      summary: '删除字典数据',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()
    const oldRecords = await db
      .select({ id: sysDictData.id, dictType: sysDictData.dictType })
      .from(sysDictData)
      .where(and(
        inArray(sysDictData.id, ids),
        eq(sysDictData.isDelete, YesOrNoEnum.NO),
      ))

    if (oldRecords.length === 0) {
      return
    }

    await db
      .update(sysDictData)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: requireCurrentUser().userName,
      })
      .where(inArray(sysDictData.id, oldRecords.map(item => item.id)))

    await deleteAppCache([
      ...new Set(oldRecords.map(item => item.dictType)),
    ].map(systemDictCacheKey))
  },
})
