import { defineHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'

import { importSystemDeptExcel } from '~server/modules/excel/definitions/dept.excel'
import { ExcelService } from '~server/modules/excel/excel-service'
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
    return await resolve(ExcelService).exportWorkbook(event, importSystemDeptExcel(), [])
  },
})
