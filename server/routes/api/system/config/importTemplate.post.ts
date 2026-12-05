import { importSystemConfigExcel } from '~server/modules/excel/definitions/config'
import { defineImportTemplateHandler } from '~server/modules/import/import-template-handler'
import { PermissionEnum } from '~shared/enums'

/** 上传并解析配置模板，暂存为导入任务，后续由 SSE 接口分批落库 */
export default defineImportTemplateHandler({
  module: 'config',
  permission: PermissionEnum.SYSTEM_CONFIG_IMPORT,
  title: '配置管理',
  method: 'SystemConfigController_importTemplate',
  operationId: 'SystemConfig_importTemplate',
  tags: ['SystemConfig'],
  summary: '导入系统配置',
  excel: importSystemConfigExcel,
})
