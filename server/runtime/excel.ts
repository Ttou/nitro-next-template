import type { H3Event } from 'nitro/h3'
import type { z } from 'zod'
import type { IExcelDefinition } from '~nestjs-modules/excel'
import { PassThrough, Readable } from 'node:stream'
import { WorkbookReader, WorkbookWriter } from '@cj-tech-master/excelts'
import { setResponseHeaders } from 'nitro/h3'
import { logger } from '~server/compat/logger'

const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const BATCH_SIZE = 1000

/** 与 nestjs-modules ExcelService 相同的默认工作表名与文件名 */
const DEFAULT_SHEET_NAME = 'Sheet1'
const defaultFileName = () => `${Date.now()}.xlsx`

/** 取字段 schema 的 description 作为表头 */
function getKeys(definition: IExcelDefinition) {
  return Object.keys(definition.schema.shape)
}

function getColumns(definition: IExcelDefinition) {
  const shape = definition.schema.shape

  return getKeys(definition).map(key => ({
    key,
    header: shape[key]?.description ?? key,
    ...definition.columns?.[key],
  }))
}

/**
 * 单元格取值：走字段 schema 的解析以应用 `transform`，
 * 解析失败时回落成原始值，避免个别脏数据让整张表导出失败
 */
function getCellValue(field: z.ZodType, value: unknown) {
  const result = field.safeParse(value)
  return result.success
    ? result.data
    : value
}

function getRows(definition: IExcelDefinition, data: unknown[]) {
  const shape = definition.schema.shape
  const keys = getKeys(definition)

  return data.map(row => Object.fromEntries(
    keys.map(key => [
      key,
      getCellValue(shape[key], (row as Record<string, unknown> | null)?.[key]),
    ]),
  ))
}

async function createWorkbook(stream: PassThrough, definition: IExcelDefinition, data: unknown[]) {
  const workbook = new WorkbookWriter({
    stream,
    useSharedStrings: true,
    useStyles: false,
  })
  const sheetName = definition.sheetName
  const sheet = workbook.addWorksheet(sheetName || DEFAULT_SHEET_NAME, definition.sheetOptions)
  const rows = getRows(definition, data)

  sheet.columns = getColumns(definition) as never

  for (let i = 0; i < rows.length; i++) {
    sheet.addRow(rows[i]).commit()

    if (i % BATCH_SIZE === 0) {
      await new Promise(resolve => setImmediate(resolve))
    }
  }

  sheet.commit()
  await workbook.commit()
}

/** 与 Nest StreamableFile 一致的下载头，返回 Web 流供 h3 直接下发 */
export async function exportExcel(event: H3Event, definition: IExcelDefinition, data: unknown[]) {
  const fileName = definition.fileName ?? defaultFileName()
  const stream = new PassThrough()

  setResponseHeaders(event, {
    'content-type': XLSX_CONTENT_TYPE,
    'content-disposition': `attachment; filename=${encodeURIComponent(fileName)}`,
  })

  createWorkbook(stream, definition, data).catch((error) => {
    logger.error(error, '导出大文件失败')
    stream.destroy(error)
  })

  return Readable.toWeb(stream) as ReadableStream
}

/** 表头取自字段 description，顺序与 schema 一致 */
export function getExcelHeaders(definition: IExcelDefinition) {
  const shape = definition.schema.shape
  return getKeys(definition).map(key => shape[key]?.description ?? key)
}

/**
 * 读取表格：按 schema 字段顺序取列，只取原始单元格值（跳过表头），
 * 与 Nest ExcelService.importFile 一致，不做校验与转换
 */
export async function readExcelRows<S extends z.ZodObject>(definition: IExcelDefinition<S>, stream: Readable): Promise<z.infer<S>[]> {
  const reader = new WorkbookReader(stream, {
    sharedStrings: 'cache',
    hyperlinks: 'ignore',
    styles: 'ignore',
  })
  const keys = Object.keys(definition.schema.shape)
  const rows: z.infer<S>[] = []
  let rowCount = 0

  for await (const worksheet of reader) {
    for await (const row of worksheet) {
      rowCount++

      if (rowCount === 1) {
        continue
      }

      const item: Record<string, unknown> = {}

      keys.forEach((key, index) => {
        item[key] = row.getCell(index + 1).value
      })

      rows.push(item as z.infer<S>)
    }
  }

  return rows
}
