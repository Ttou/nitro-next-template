import { and, eq, like } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysDictData } from '~db/schema'
import { db } from '~server/infra/db'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { exportSystemDictDataExcel } from '~server/modules/excel/definitions/dict-data.excel'
import { exportExcel } from '~server/modules/excel/io'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
import { findSystemDictDataListReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按筛选条件导出全部匹配的字典项 */
export default defineValidatedHandler({
  validate: {
    body: findSystemDictDataListReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DICT_DATA_EXPORT),
    operLog({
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
    const data = await db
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

    return await exportExcel(event, exportSystemDictDataExcel(), data)
  },
})
