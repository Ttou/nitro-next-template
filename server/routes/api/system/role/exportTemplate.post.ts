import { importSystemRoleExcel } from '~server/modules/excel/definitions/role'
import { defineExportTemplateHandler } from '~server/modules/excel/export-template-handler'
import { PermissionEnum } from '~shared/enums'

/** 导出系统角色空白导入模板 */
export default defineExportTemplateHandler({
  permission: PermissionEnum.SYSTEM_ROLE_IMPORT,
  operationId: 'SystemRole_exportTemplate',
  tags: ['SystemRole'],
  summary: '导出系统角色导入模板',
  excel: importSystemRoleExcel,
})
