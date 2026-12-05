import type { IExcelDefinition } from '~server/lib/excel'
import { defineHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { ExcelService } from '~server/modules/excel/excel-service'

/** 导出空白导入模板：各业务模块只提供自身元数据与 Excel 定义 */
interface IExportTemplateHandlerOptions {
  permission: string
  operationId: string
  tags: string[]
  summary: string
  excel: () => IExcelDefinition
}

/** 导出空白导入模板，响应为 xlsx 二进制 */
export function defineExportTemplateHandler(options: IExportTemplateHandlerOptions) {
  return defineHandler({
    middleware: [
      AuthGuard.permission(options.permission),
    ],
    meta: {
      openAPI: {
        operationId: options.operationId,
        tags: options.tags,
        summary: options.summary,
        responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      },
    },
    async handler(event) {
      return await resolve(ExcelService).exportWorkbook(event, options.excel(), [])
    },
  })
}
