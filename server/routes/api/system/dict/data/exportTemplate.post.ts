import { importSystemDictDataExcel } from '~server/modules/excel/definitions/dict-data'
import { defineExportTemplateHandler } from '~server/modules/excel/export-template-handler'
import { PermissionEnum } from '~shared/enums'

/** 导出字典数据空白导入模板 */
export default defineExportTemplateHandler({
  permission: PermissionEnum.SYSTEM_DICT_DATA_IMPORT,
  source: import.meta.url,
  summary: '导出字典数据导入模板',
  excel: importSystemDictDataExcel,
})
