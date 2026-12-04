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
import { createSystemDictDataReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 新建字典项；同类型下 dictValue 已存在（含软删除记录）时抛错 */
export default defineValidatedHandler({
  validate: {
    body: createSystemDictDataReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DICT_DATA_CREATE),
    operLog({
      title: '字典数据',
      businessType: OperLogBusinessTypeEnum.INSERT,
      method: 'SystemDictDataController_create',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictData_create',
      tags: ['SystemDictData'],
      summary: '创建字典数据',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const dto = await event.req.json()
    const [oldRecord] = await db
      .select({ id: sysDictData.id })
      .from(sysDictData)
      .where(and(
        eq(sysDictData.dictType, dto.dictType),
        eq(sysDictData.dictValue, dto.dictValue),
      ))
      .limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.DICT_VALUE_EXIST_ERROR),
      })
    }

    await db
      .insert(sysDictData)
      .values({
        ...dto,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        createBy: requireCurrentUser().userName,
      })

    await deleteAppCache([
      systemDictCacheKey(dto.dictType),
    ])
  },
})
