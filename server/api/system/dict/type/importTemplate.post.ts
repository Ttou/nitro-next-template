import { Readable } from 'node:stream'
import { defineHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { importSystemDictTypeExcel } from '~server/container/modules/excel/definitions/dict-type.excel'
import { ExcelService } from '~server/container/modules/excel/io'
import { ImportTaskService } from '~server/container/modules/import/import-task'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { receiveUpload } from '~server/container/modules/storage/upload'
import { openAPIResponses } from '~server/lib/openapi'
import { importTaskStartResSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

const MAX_IMPORT_SIZE = 10 * 1024 * 1024

/** 上传并解析字典类型模板，暂存为导入任务，后续由 SSE 接口分批落库 */
export default defineHandler({
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DICT_TYPE_IMPORT),
    OperLogService.operLog({
      title: '字典类型',
      businessType: OperLogBusinessTypeEnum.IMPORT,
      method: 'SystemDictTypeController_importTemplate',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictType_importTemplate',
      tags: ['SystemDictType'],
      summary: '导入字典类型',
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
    const excel = importSystemDictTypeExcel()
    const rows = await resolve(ExcelService).readRows(excel, Readable.from(file.data))
    const taskId = await resolve(ImportTaskService).create(
      'dict-type',
      rows,
      resolve(ExcelService).getHeaders(excel),
      resolve(RequestContext).requireCurrentUser().id,
    )

    return { taskId }
  },
})
