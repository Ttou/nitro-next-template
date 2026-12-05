import type { H3Event } from 'nitro/h3'
import type { z } from 'zod'
import type { IExcelDefinition } from '~server/lib/excel'
import { PassThrough, Readable } from 'node:stream'
import { Column, Stream } from 'documonster/excel'
import { HTTPError } from 'nitro/h3'
import { Component } from '~server/container/component'
import { logger } from '~server/lib/logger'

const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const BATCH_SIZE = 1000

/**
 * 单次导入的数据行数上限。
 *
 * 导入会把全部行累积到内存再暂存为任务，10MB 的 xlsx 可以塞进上百万行；
 * 超限直接拒绝，避免单个请求把进程内存打满。
 */
const MAX_IMPORT_ROWS = 50_000

/** 未指定工作表名与文件名时的兜底值 */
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
  const workbook = new Stream.WorkbookWriter({
    stream,
    useSharedStrings: true,
    useStyles: false,
  })
  const sheetName = definition.sheetName
  const sheet = workbook.addWorksheet(sheetName || DEFAULT_SHEET_NAME, definition.sheetOptions)
  const rows = getRows(definition, data)

  Column.setDefinitions(sheet, getColumns(definition))

  for (let i = 0; i < rows.length; i++) {
    Stream.commitRow(sheet.addRow(rows[i]))

    if (i % BATCH_SIZE === 0) {
      await new Promise(resolve => setImmediate(resolve))
    }
  }

  sheet.commit()
  await workbook.commit()
}

/** Excel 读写：流式导出、表头与行解析 */
export class ExcelService extends Component {
  static override readonly key = 'excel'
  static override readonly order = 360

  /** 下载头沿用既有约定，返回 Web 流供 h3 直接下发 */
  async export(event: H3Event, definition: IExcelDefinition, data: unknown[]) {
    const fileName = definition.fileName ?? defaultFileName()
    const stream = new PassThrough()

    event.res.headers.set('content-type', XLSX_CONTENT_TYPE)
    event.res.headers.set('content-disposition', `attachment; filename=${encodeURIComponent(fileName)}`)

    createWorkbook(stream, definition, data).catch((error) => {
      logger.error(error, '导出大文件失败')
      stream.destroy(error)
    })

    return Readable.toWeb(stream) as ReadableStream
  }

  /** 表头取自字段 description，顺序与 schema 一致 */
  getHeaders(definition: IExcelDefinition) {
    const shape = definition.schema.shape
    return getKeys(definition).map(key => shape[key]?.description ?? key)
  }

  /**
   * 读取表格：按 schema 字段顺序取列，只取原始单元格值（跳过表头），
   * 不做校验与转换；数据行超过 {@link MAX_IMPORT_ROWS} 时抛 400
   */
  async readRows<S extends z.ZodObject>(definition: IExcelDefinition<S>, stream: Readable): Promise<z.infer<S>[]> {
    const reader = new Stream.WorkbookReader(stream, {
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

        if (rows.length >= MAX_IMPORT_ROWS) {
          throw new HTTPError({
            status: 400,
            message: `导入行数超过上限（${MAX_IMPORT_ROWS} 行），请拆分后重试`,
          })
        }

        const item: Record<string, unknown> = {}
        const values = Stream.getRowValues(row)

        keys.forEach((key, index) => {
          item[key] = values[index]
        })

        rows.push(item as z.infer<S>)
      }
    }

    return rows
  }
}
