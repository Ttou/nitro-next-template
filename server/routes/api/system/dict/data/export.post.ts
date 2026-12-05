import { and, eq, like } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysDictData } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { exportSystemDictDataExcel } from '~server/modules/excel/definitions/dict-data.excel'

import { ExcelService } from '~server/modules/excel/excel-service'
import { OperLogService } from '~server/modules/log/oper-log'
import { findSystemDictDataListReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按筛选条件导出全部匹配的字典项 */
export default defineValidatedHandler({
  validate: {
    body: findSystemDictDataListReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DICT_DATA_EXPORT),
    OperLogService.withOperLog({
      title: '字典数据',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'SystemDictDataController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictData_export',
      tags: ['SystemDictData'],
      summary: '导出字典数据',
      responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    },
  },
  async handler(event) {
    const { dictType, dictLabel, isAvailable } = await event.req.json()
    const data = await resolve(Database).client.select().from(sysDictData).where(and(
      eq(sysDictData.dictType, dictType),
      dictLabel
        ? like(sysDictData.dictLabel, `%${dictLabel}%`)
        : undefined,
      isAvailable
        ? eq(sysDictData.isAvailable, isAvailable)
        : undefined,
      eq(sysDictData.isDelete, YesOrNoEnum.NO),
    ))

    return await resolve(ExcelService).exportWorkbook(event, exportSystemDictDataExcel(), data)
  },
})
