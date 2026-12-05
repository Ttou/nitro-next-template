import { importSystemDictTypeExcel } from '~server/modules/excel/definitions/dict-type'
import { defineExportTemplateHandler } from '~server/modules/excel/export-template-handler'
import { PermissionEnum } from '~shared/enums'

/** 导出字典类型空白导入模板 */
export default defineExportTemplateHandler({
  permission: PermissionEnum.SYSTEM_DICT_TYPE_IMPORT,
  tag: 'SystemDictType',
  action: 'exportTemplate',
  summary: '导出字典类型导入模板',
  excel: importSystemDictTypeExcel,
})
