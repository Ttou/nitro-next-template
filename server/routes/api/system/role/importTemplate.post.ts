import { importSystemRoleExcel } from '~server/modules/excel/definitions/role'
import { defineImportTemplateHandler } from '~server/modules/import/import-template-handler'
import { PermissionEnum } from '~shared/enums'

/** 上传并解析角色模板，暂存为导入任务，后续由 SSE 接口分批落库 */
export default defineImportTemplateHandler({
  module: 'role',
  permission: PermissionEnum.SYSTEM_ROLE_IMPORT,
  title: '角色管理',
  method: 'SystemRoleController_importTemplate',
  operationId: 'SystemRole_importTemplate',
  tags: ['SystemRole'],
  summary: '导入系统角色',
  excel: importSystemRoleExcel,
})
