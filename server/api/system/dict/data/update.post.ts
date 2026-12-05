import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDictData } from '~db/schema'
import { ErrorEnum, systemDictCacheKey } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { CacheService } from '~server/container/modules/system/cache'
import { openAPIResponses } from '~server/lib/openapi'
import { updateSystemDictDataReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按 id + dictValue 定位记录后局部更新，并失效新旧字典类型的缓存 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemDictDataReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DICT_DATA_UPDATE),
    OperLogService.operLog({
      title: '字典数据',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'SystemDictDataController_update',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictData_update',
      tags: ['SystemDictData'],
      summary: '更新字典数据',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, dictValue, ...rest } = await event.req.json()
    const [oldRecord] = await resolve(Database).client.select({ id: sysDictData.id, dictType: sysDictData.dictType }).from(sysDictData).where(and(
      eq(sysDictData.id, id),
      eq(sysDictData.dictValue, dictValue),
      eq(sysDictData.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.DICT_VALUE_NOT_FOUND_ERROR),
      })
    }

    await resolve(Database).client.update(sysDictData).set({
      ...rest,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(eq(sysDictData.id, id))

    // 更新可能把字典数据改挂到其他字典类型，旧、新类型的缓存都要失效
    await resolve(CacheService).delete([
      ...new Set([oldRecord.dictType, rest.dictType]),
    ].map(systemDictCacheKey))
  },
})
