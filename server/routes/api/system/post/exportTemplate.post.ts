import { defineHandler } from 'nitro/h3'
import { importSystemPostExcel } from '~server/lib/excel-definitions/post.excel'
import { exportExcel } from '~server/runtime/excel'
import { permission, requireLogin } from '~server/runtime/guards'
import { PermissionEnum } from '~shared/enums'

/** 导出空白导入模板 */
export default defineHandler({
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_POST_IMPORT),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPostController_exportTemplate',
      tags: ['SystemPost'],
      summary: '导出系统岗位导入模板',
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
    return await exportExcel(event, importSystemPostExcel(), [])
  },
})
