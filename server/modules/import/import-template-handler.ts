import type { IExcelDefinition } from '~server/lib/excel'
import type { ImportTaskModule } from '~server/modules/import/import-task'
import { Readable } from 'node:stream'
import { defineHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { MAX_IMPORT_SIZE } from '~server/core/constants'
import { receiveUpload } from '~server/lib/multipart'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { RequestContext } from '~server/modules/auth/request-context'
import { ExcelService } from '~server/modules/excel/excel-service'
import { ImportTaskService } from '~server/modules/import/import-task'
import { OperLogService } from '~server/modules/log/oper-log'
import { importTaskStartResSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum } from '~shared/enums'

/** 导入模板上传：各业务模块只提供自身元数据与 Excel 定义 */
interface ImportTemplateHandlerOptions {
  module: ImportTaskModule
  permission: string
  /** 操作日志模块名 */
  title: string
  /** 操作日志方法名 */
  method: string
  operationId: string
  tags: string[]
  summary: string
  excel: () => IExcelDefinition
}

/**
 * 上传并解析导入模板，暂存为导入任务，后续由 SSE 接口分批落库。
 *
 * 七个业务模块的流程完全一致，仅模块名、权限与 Excel 定义不同。
 */
export function defineImportTemplateHandler(options: ImportTemplateHandlerOptions) {
  return defineHandler({
    middleware: [
      AuthGuard.permission(options.permission),
      OperLogService.withOperLog({
        title: options.title,
        businessType: OperLogBusinessTypeEnum.IMPORT,
        method: options.method,
      }),
    ],
    meta: {
      openAPI: {
        operationId: options.operationId,
        tags: options.tags,
        summary: options.summary,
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
      const excel = options.excel()
      const rows = await resolve(ExcelService).readRows(excel, Readable.from(file.data))
      const taskId = await resolve(ImportTaskService).createTask(
        options.module,
        rows,
        resolve(ExcelService).getHeaders(excel),
        resolve(RequestContext).requireCurrentUser().id,
      )

      return { taskId }
    },
  })
}
