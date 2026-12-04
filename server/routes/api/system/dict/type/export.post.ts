import { and, eq, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysDictType } from '~db/schema'
import { db } from '~server/compat/db'
import { exportSystemDictTypeExcel } from '~server/lib/excel-definitions/dict-type.excel'
import { exportExcel } from '~server/runtime/excel'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { findSystemDictTypePageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按筛选条件导出当前页字典类型（与列表查询使用同一分页参数） */
export default defineValidatedHandler({
  validate: {
    body: findSystemDictTypePageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DICT_TYPE_EXPORT),
    operLog({
      title: '字典类型',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'SystemDictTypeController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictTypeController_export',
      tags: ['SystemDictType'],
      summary: '导出字典类型',
      responses: {
        200: {
          description: '请求成功',
          content: {
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
              schema: { type: 'string', format: 'binary' },
            },
          },
        },
      },
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()
    const where = and(
      rest.dictName
        ? like(sysDictType.dictName, `%${rest.dictName}%`)
        : undefined,
      rest.dictType
        ? like(sysDictType.dictType, `%${rest.dictType}%`)
        : undefined,
      rest.isAvailable
        ? eq(sysDictType.isAvailable, rest.isAvailable)
        : undefined,
      rest.beginTime
        ? and(gte(sysDictType.createdAt, new Date(rest.beginTime)), rest.endTime
            ? lte(sysDictType.createdAt, new Date(rest.endTime))
            : undefined)
        : undefined,
      eq(sysDictType.isDelete, YesOrNoEnum.NO),
    )

    const data = await db
      .select()
      .from(sysDictType)
      .where(where)
      .limit(pageSize)
      .offset((page - 1) * pageSize)

    return await exportExcel(event, exportSystemDictTypeExcel(), data)
  },
})
