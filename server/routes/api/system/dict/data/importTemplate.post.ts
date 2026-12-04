import { Readable } from 'node:stream'
import { defineHandler } from 'nitro/h3'
import { importSystemDictDataExcel } from '~server/lib/excel-definitions/dict-data.excel'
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

/** 上传并解析字典数据模板，暂存为导入任务，后续由 SSE 接口分批落库 */
export default defineHandler({
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DICT_DATA_IMPORT),
    operLog({
      title: '字典数据',
      businessType: OperLogBusinessTypeEnum.IMPORT,
      method: 'SystemDictDataController_importTemplate',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictDataController_importTemplate',
      tags: ['SystemDictData'],
      summary: '导入字典数据',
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
    const excel = importSystemDictDataExcel()
    const rows = await readExcelRows(excel, Readable.from(file.data))
    const taskId = await createImportTask(
      'dict-data',
      rows,
      getExcelHeaders(excel),
      requireCurrentUser().id,
    )

    return { taskId }
  },
})
