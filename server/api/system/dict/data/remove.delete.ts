import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysDictData } from '~db/schema'
import { systemDictCacheKey } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { CacheService } from '~server/container/modules/system/cache'
import { openAPIResponses } from '~server/lib/openapi'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 软删除字典项，并清除这些记录所属字典类型的缓存 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DICT_DATA_REMOVE),
    OperLogService.operLog({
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
    const oldRecords = await resolve(Database).client.select({ id: sysDictData.id, dictType: sysDictData.dictType }).from(sysDictData).where(and(
      inArray(sysDictData.id, ids),
      eq(sysDictData.isDelete, YesOrNoEnum.NO),
    ))

    if (oldRecords.length === 0) {
      return
    }

    await resolve(Database).client.update(sysDictData).set({
      isDelete: YesOrNoEnum.YES,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(inArray(sysDictData.id, oldRecords.map(item => item.id)))

    await resolve(CacheService).delete([
      ...new Set(oldRecords.map(item => item.dictType)),
    ].map(systemDictCacheKey))
  },
})
