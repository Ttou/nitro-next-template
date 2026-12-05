import { importSystemDictDataExcel } from '~server/modules/excel/definitions/dict-data'
import { defineImportTemplateHandler } from '~server/modules/import/import-template-handler'
import { PermissionEnum } from '~shared/enums'

/** 上传并解析字典数据模板，暂存为导入任务，后续由 SSE 接口分批落库 */
export default defineImportTemplateHandler({
  module: 'dict-data',
  permission: PermissionEnum.SYSTEM_DICT_DATA_IMPORT,
  title: '字典数据',
  method: 'SystemDictDataController_importTemplate',
  operationId: 'SystemDictData_importTemplate',
  tags: ['SystemDictData'],
  summary: '导入字典数据',
  excel: importSystemDictDataExcel,
})
