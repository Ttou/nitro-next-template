import { importSystemPostExcel } from '~server/modules/excel/definitions/post'
import { defineExportTemplateHandler } from '~server/modules/excel/export-template-handler'
import { PermissionEnum } from '~shared/enums'

/** 导出系统岗位空白导入模板 */
export default defineExportTemplateHandler({
  permission: PermissionEnum.SYSTEM_POST_IMPORT,
  operationId: 'SystemPost_exportTemplate',
  tags: ['SystemPost'],
  summary: '导出系统岗位导入模板',
  excel: importSystemPostExcel,
})
