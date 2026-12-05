import { importSystemConfigExcel } from '~server/modules/excel/definitions/config'
import { defineExportTemplateHandler } from '~server/modules/excel/export-template-handler'
import { PermissionEnum } from '~shared/enums'

/** 导出系统配置空白导入模板 */
export default defineExportTemplateHandler({
  permission: PermissionEnum.SYSTEM_CONFIG_IMPORT,
  operationId: 'SystemConfig_exportTemplate',
  tags: ['SystemConfig'],
  summary: '导出系统配置导入模板',
  excel: importSystemConfigExcel,
})
