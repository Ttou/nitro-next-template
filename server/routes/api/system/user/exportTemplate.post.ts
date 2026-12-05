import { importSystemUserExcel } from '~server/modules/excel/definitions/user'
import { defineExportTemplateHandler } from '~server/modules/excel/export-template-handler'
import { PermissionEnum } from '~shared/enums'

/** 导出系统用户空白导入模板 */
export default defineExportTemplateHandler({
  permission: PermissionEnum.SYSTEM_USER_IMPORT,
  operationId: 'SystemUser_exportTemplate',
  tags: ['SystemUser'],
  summary: '导出系统用户导入模板',
  excel: importSystemUserExcel,
})
