import { defineHandler } from 'nitro/h3'
import { importSystemDeptExcel } from '~server/lib/excel-definitions/dept.excel'
import { exportExcel } from '~server/runtime/excel'
import { permission, requireLogin } from '~server/runtime/guards'
import { PermissionEnum } from '~shared/enums'

/** 导出空白导入模板 */
export default defineHandler({
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DEPT_IMPORT),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDeptController_exportTemplate',
      tags: ['SystemDept'],
      summary: '导出部门导入模板',
      responses: {
        200: {
          description: '请求成功',
          content: {
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
              schema: { type: 'string', format: 'binary' },
            },
          },
        },
      },
    },
  },
  async handler(event) {
    return await exportExcel(event, importSystemDeptExcel(), [])
  },
})
