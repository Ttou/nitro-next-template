import { defineHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { importSystemDictDataExcel } from '~server/container/modules/excel/definitions/dict-data.excel'

import { ExcelService } from '~server/container/modules/excel/io'
import { openAPIResponses } from '~server/lib/openapi'
import { PermissionEnum } from '~shared/enums'

/** 导出空白导入模板 */
export default defineHandler({
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DICT_DATA_IMPORT),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictData_exportTemplate',
      tags: ['SystemDictData'],
      summary: '导出字典数据导入模板',
      responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    },
  },
  async handler(event) {
    return await resolve(ExcelService).export(event, importSystemDictDataExcel(), [])
  },
})
