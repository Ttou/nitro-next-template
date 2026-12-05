import { defineHandler } from 'nitro/h3'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { openAPIResponses } from '~server/lib/openapi'
import { importSystemDeptExcel } from '~server/modules/excel/definitions/dept.excel'
import { exportExcel } from '~server/modules/excel/io'
import { PermissionEnum } from '~shared/enums'

/** 导出空白导入模板 */
export default defineHandler({
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DEPT_IMPORT),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDept_exportTemplate',
      tags: ['SystemDept'],
      summary: '导出部门导入模板',
      responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    },
  },
  async handler(event) {
    return await exportExcel(event, importSystemDeptExcel(), [])
  },
})
