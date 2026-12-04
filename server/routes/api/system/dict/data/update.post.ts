import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDictData } from '~db/schema'
import { ErrorEnum, systemDictCacheKey } from '~server/constants/enums'
import { db } from '~server/infra/db'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { deleteAppCache } from '~server/modules/system/cache'
import { openAPIResponses } from '~server/openapi/schema'
import { updateSystemDictDataReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按 id + dictValue 定位记录后局部更新，并失效新旧字典类型的缓存 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemDictDataReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DICT_DATA_UPDATE),
    operLog({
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
    const [oldRecord] = await db
      .select({ id: sysDictData.id, dictType: sysDictData.dictType })
      .from(sysDictData)
      .where(and(
        eq(sysDictData.id, id),
        eq(sysDictData.dictValue, dictValue),
        eq(sysDictData.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.DICT_VALUE_NOT_FOUND_ERROR),
      })
    }

    await db
      .update(sysDictData)
      .set({
        ...rest,
        updateBy: requireCurrentUser().userName,
      })
      .where(eq(sysDictData.id, id))

    // 更新可能把字典数据改挂到其他字典类型，旧、新类型的缓存都要失效
    await deleteAppCache([
      ...new Set([oldRecord.dictType, rest.dictType]),
    ].map(systemDictCacheKey))
  },
})
