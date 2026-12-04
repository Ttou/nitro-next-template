import { and, eq, like } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { z } from 'zod'
import { sysDictData } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findSystemDictDataListReqSchema, sysDictDataEntitySchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 查询指定字典类型下未删除的字典项，支持标签与可用状态过滤 */
export default defineValidatedHandler({
  validate: {
    body: findSystemDictDataListReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DICT_DATA_FIND_LIST),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictDataController_findList',
      tags: ['SystemDictData'],
      summary: '查询字典数据列表',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(z.array(sysDictDataEntitySchema())),
        },
      },
    },
  },
  async handler(event) {
    const { dictType, dictLabel, isAvailable } = await event.req.json()

    return await db
      .select()
      .from(sysDictData)
      .where(and(
        eq(sysDictData.dictType, dictType),
        dictLabel
          ? like(sysDictData.dictLabel, `%${dictLabel}%`)
          : undefined,
        isAvailable
          ? eq(sysDictData.isAvailable, isAvailable)
          : undefined,
        eq(sysDictData.isDelete, YesOrNoEnum.NO),
      ))
  },
})
