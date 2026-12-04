import { Readable } from 'node:stream'
import { defineHandler } from 'nitro/h3'
import { importSystemConfigExcel } from '~server/lib/excel-definitions/config.excel'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { requireCurrentUser } from '~server/runtime/context'
import { getExcelHeaders, readExcelRows } from '~server/runtime/excel'
import { permission, requireLogin } from '~server/runtime/guards'
import { createImportTask } from '~server/runtime/import-task'
import { operLog } from '~server/runtime/oper-log'
import { receiveUpload } from '~server/runtime/upload'
import { importTaskStartResSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

const MAX_IMPORT_SIZE = 10 * 1024 * 1024

/** 上传并解析配置模板，暂存为导入任务，后续由 SSE 接口分批落库 */
export default defineHandler({
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_CONFIG_IMPORT),
    operLog({
      title: '配置管理',
      businessType: OperLogBusinessTypeEnum.IMPORT,
      method: 'SystemConfigController_importTemplate',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemConfigController_importTemplate',
      tags: ['SystemConfig'],
      summary: '导入系统配置',
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: {
                file: {
                  type: 'string',
                  format: 'binary',
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(importTaskStartResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const file = await receiveUpload(event, {
      maxSize: MAX_IMPORT_SIZE,
      xlsxOnly: true,
    })
    const excel = importSystemConfigExcel()
    const rows = await readExcelRows(excel, Readable.from(file.data))
    const taskId = await createImportTask(
      'config',
      rows,
      getExcelHeaders(excel),
      requireCurrentUser().id,
    )

    return { taskId }
  },
})
