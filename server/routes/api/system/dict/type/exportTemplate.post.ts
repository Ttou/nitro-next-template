import { defineHandler } from 'nitro/h3'
import { importSystemDictTypeExcel } from '~server/lib/excel-definitions/dict-type.excel'
import { openAPIResponses } from '~server/openapi/schema'
import { exportExcel } from '~server/runtime/excel'
import { permission, requireLogin } from '~server/runtime/guards'
import { PermissionEnum } from '~shared/enums'

/** 导出空白导入模板 */
export default defineHandler({
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DICT_TYPE_IMPORT),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictType_exportTemplate',
      tags: ['SystemDictType'],
      summary: '导出字典类型导入模板',
      responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    },
  },
  async handler(event) {
    return await exportExcel(event, importSystemDictTypeExcel(), [])
  },
})
