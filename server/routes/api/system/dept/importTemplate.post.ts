import { importSystemDeptExcel } from '~server/modules/excel/definitions/dept'
import { defineImportTemplateHandler } from '~server/modules/import/import-template-handler'
import { PermissionEnum } from '~shared/enums'

/** 上传并解析部门模板，暂存为导入任务，后续由 SSE 接口分批落库 */
export default defineImportTemplateHandler({
  module: 'dept',
  permission: PermissionEnum.SYSTEM_DEPT_IMPORT,
  title: '部门管理',
  method: 'SystemDeptController_importTemplate',
  operationId: 'SystemDept_importTemplate',
  tags: ['SystemDept'],
  summary: '导入部门',
  excel: importSystemDeptExcel,
})
