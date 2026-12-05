import { importSystemDictTypeExcel } from '~server/modules/excel/definitions/dict-type'
import { defineImportTemplateHandler } from '~server/modules/import/import-template-handler'
import { PermissionEnum } from '~shared/enums'

/** 上传并解析字典类型模板，暂存为导入任务，后续由 SSE 接口分批落库 */
export default defineImportTemplateHandler({
  module: 'dict-type',
  permission: PermissionEnum.SYSTEM_DICT_TYPE_IMPORT,
  title: '字典类型',
  method: 'SystemDictTypeController_importTemplate',
  operationId: 'SystemDictType_importTemplate',
  tags: ['SystemDictType'],
  summary: '导入字典类型',
  excel: importSystemDictTypeExcel,
})
