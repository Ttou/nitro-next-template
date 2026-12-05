import { importSystemPostExcel } from '~server/modules/excel/definitions/post'
import { defineImportTemplateHandler } from '~server/modules/import/import-template-handler'
import { PermissionEnum } from '~shared/enums'

/** 上传并解析岗位模板，暂存为导入任务，后续由 SSE 接口分批落库 */
export default defineImportTemplateHandler({
  module: 'post',
  permission: PermissionEnum.SYSTEM_POST_IMPORT,
  title: '岗位管理',
  method: 'SystemPostController_importTemplate',
  operationId: 'SystemPost_importTemplate',
  tags: ['SystemPost'],
  summary: '导入系统岗位',
  excel: importSystemPostExcel,
})
