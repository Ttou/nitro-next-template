import { defineValidatedHandler } from 'nitro/h3'
import { sysDictType } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { exportSystemDictTypeExcel } from '~server/container/modules/excel/definitions/dict-type.excel'
import { ExcelService } from '~server/container/modules/excel/io'

import { OperLogService } from '~server/container/modules/log/oper-log'
import { buildDictTypeCondition } from '~server/container/modules/system/list-query'
import { openAPIResponses } from '~server/lib/openapi'
import { findSystemDictTypePageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按筛选条件导出当前页字典类型（与列表查询使用同一分页参数） */
export default defineValidatedHandler({
  validate: {
    body: findSystemDictTypePageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DICT_TYPE_EXPORT),
    OperLogService.operLog({
      title: '字典类型',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'SystemDictTypeController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictType_export',
      tags: ['SystemDictType'],
      summary: '导出字典类型',
      responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()
    const where = buildDictTypeCondition(rest)

    const data = await resolve(Database).client.select().from(sysDictType).where(where).limit(pageSize).offset((page - 1) * pageSize)

    return await resolve(ExcelService).export(event, exportSystemDictTypeExcel(), data)
  },
})
