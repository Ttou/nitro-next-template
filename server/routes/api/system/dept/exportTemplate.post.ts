import { importSystemDeptExcel } from '~server/modules/excel/definitions/dept'
import { defineExportTemplateHandler } from '~server/modules/excel/export-template-handler'
import { PermissionEnum } from '~shared/enums'

/** 导出部门空白导入模板 */
export default defineExportTemplateHandler({
  permission: PermissionEnum.SYSTEM_DEPT_IMPORT,
  operationId: 'SystemDept_exportTemplate',
  tags: ['SystemDept'],
  summary: '导出部门导入模板',
  excel: importSystemDeptExcel,
})
