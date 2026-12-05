import { defineHandler } from 'nitro/h3'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { openAPIResponses } from '~server/lib/openapi'
import { importSystemPostExcel } from '~server/modules/excel/definitions/post.excel'
import { exportExcel } from '~server/modules/excel/io'
import { PermissionEnum } from '~shared/enums'

/** 导出空白导入模板 */
export default defineHandler({
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_POST_IMPORT),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPost_exportTemplate',
      tags: ['SystemPost'],
      summary: '导出系统岗位导入模板',
      responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    },
  },
  async handler(event) {
    return await exportExcel(event, importSystemPostExcel(), [])
  },
})
