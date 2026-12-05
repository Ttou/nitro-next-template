import { defineHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'

import { importSystemUserExcel } from '~server/modules/excel/definitions/user.excel'
import { ExcelService } from '~server/modules/excel/excel-service'
import { PermissionEnum } from '~shared/enums'

/** 导出空白导入模板 */
export default defineHandler({
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_USER_IMPORT),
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
    return await resolve(ExcelService).exportWorkbook(event, importSystemUserExcel(), [])
  },
})
