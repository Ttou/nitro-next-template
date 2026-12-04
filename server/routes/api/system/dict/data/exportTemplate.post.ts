import { defineHandler } from 'nitro/h3'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { importSystemDictDataExcel } from '~server/modules/excel/definitions/dict-data.excel'
import { exportExcel } from '~server/modules/excel/io'
import { openAPIResponses } from '~server/openapi/schema'
import { PermissionEnum } from '~shared/enums'

/** 导出空白导入模板 */
export default defineHandler({
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DICT_DATA_IMPORT),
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
    return await exportExcel(event, importSystemDictDataExcel(), [])
  },
})
