import { importSystemUserExcel } from '~server/modules/excel/definitions/user'
import { defineImportTemplateHandler } from '~server/modules/import/import-template-handler'
import { PermissionEnum } from '~shared/enums'

/** 上传并解析用户模板，暂存为导入任务，后续由 SSE 接口分批落库 */
export default defineImportTemplateHandler({
  module: 'user',
  permission: PermissionEnum.SYSTEM_USER_IMPORT,
  title: '用户管理',
  method: 'SystemUserController_importTemplate',
  operationId: 'SystemUser_importTemplate',
  tags: ['SystemUser'],
  summary: '导入系统用户',
  excel: importSystemUserExcel,
})
