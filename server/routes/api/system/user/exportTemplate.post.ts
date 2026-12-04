import { defineHandler } from 'nitro/h3'
import { importSystemUserExcel } from '~server/lib/excel-definitions/user.excel'
import { openAPIResponses } from '~server/openapi/schema'
import { exportExcel } from '~server/runtime/excel'
import { permission, requireLogin } from '~server/runtime/guards'
import { PermissionEnum } from '~shared/enums'

/** 导出空白导入模板 */
export default defineHandler({
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_USER_IMPORT),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemUser_exportTemplate',
      tags: ['SystemUser'],
      summary: '导出系统用户导入模板',
      responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    },
  },
  async handler(event) {
    return await exportExcel(event, importSystemUserExcel(), [])
  },
})
