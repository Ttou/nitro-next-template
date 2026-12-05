import { Readable } from 'node:stream'
import { defineHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { receiveUpload } from '~server/container/modules/storage/upload'
import { openAPIResponses } from '~server/lib/openapi'
import { importSystemConfigExcel } from '~server/modules/excel/definitions/config.excel'
import { getExcelHeaders, readExcelRows } from '~server/modules/excel/io'
import { createImportTask } from '~server/modules/import/import-task'
import { operLog } from '~server/modules/log/oper-log'
import { importTaskStartResSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

const MAX_IMPORT_SIZE = 10 * 1024 * 1024

/** 上传并解析配置模板，暂存为导入任务，后续由 SSE 接口分批落库 */
export default defineHandler({
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_CONFIG_IMPORT),
    operLog({
      title: '配置管理',
      businessType: OperLogBusinessTypeEnum.IMPORT,
      method: 'SystemConfigController_importTemplate',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemConfig_importTemplate',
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
      responses: openAPIResponses(importTaskStartResSchema()),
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
      resolve(RequestContext).requireCurrentUser().id,
    )

    return { taskId }
  },
})
