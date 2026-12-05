import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDictData } from '~db/schema'
import { resolve } from '~server/container'
import { CacheService } from '~server/core/cache'
import { ErrorEnum, systemDictCacheKey } from '~server/core/constants/enums'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { RequestContext } from '~server/modules/auth/request-context'
import { OperLogService } from '~server/modules/log/oper-log'
import { createSystemDictDataReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 新建字典项；同类型下未删除的 dictValue 已存在时抛错 */
export default defineValidatedHandler({
  validate: {
    body: createSystemDictDataReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DICT_DATA_CREATE),
    OperLogService.withOperLog({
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
    // 只和未删除的记录比对：唯一索引已含 is_delete，软删的同值字典项不占用名额
    const [oldRecord] = await resolve(Database).client.select({ id: sysDictData.id }).from(sysDictData).where(and(
      eq(sysDictData.isDelete, YesOrNoEnum.NO),
      eq(sysDictData.dictType, dto.dictType),
      eq(sysDictData.dictValue, dto.dictValue),
    )).limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.DICT_VALUE_EXIST_ERROR),
      })
    }

    await resolve(Database).client.insert(sysDictData).values({
      ...dto,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
      createBy: resolve(RequestContext).requireCurrentUser().userName,
    })

    await resolve(CacheService).delete([
      systemDictCacheKey(dto.dictType),
    ])
  },
})
