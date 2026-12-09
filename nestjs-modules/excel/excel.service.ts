import type { StreamableFileOptions } from '@nestjs/common/file-stream/interfaces/index.js'
import type { ClassConstructor } from 'class-transformer'
import type { Readable } from 'node:stream'
import type { ExcelModuleOptions, IExcelFileOptions } from './excel.interface'
import { PassThrough } from 'node:stream'
import { Inject, Injectable, Logger, StreamableFile } from '@nestjs/common'
import { instanceToPlain } from 'class-transformer'
import { Stream, Workbook } from 'documonster/excel'
import { isFunction } from 'es-toolkit'
import { defaultOptions } from './excel.constant'
import { EXCEL_COLUMN_EXPOSE, EXCEL_COLUMN_METADATA, EXCEL_FILE_METADATA } from './excel.decorator'
import { MODULE_OPTIONS_TOKEN } from './excel.module-define'

/**
 * 表格服务：基于 documonster 流式读写 xlsx。
 *
 * 列顺序与表头由 DTO 类上的 `@ExcelColumn` 决定，
 * 导出时通过 class-transformer 的 `excel:column:expose` 分组只序列化表格列。
 */
@Injectable()
export class ExcelService {
  private readonly logger = new Logger(ExcelService.name)
  private options: ExcelModuleOptions

  constructor(
    @Inject(MODULE_OPTIONS_TOKEN) private moduleOptions: ExcelModuleOptions,
  ) {
    this.options = Object.assign({}, defaultOptions, this.moduleOptions)
  }

  /**
   * 导入表格
   *
   * 按 DTO 字段顺序读取列，只取原始单元格值，不做校验与转换：
   * 空单元格同样要能落到对象上，缺失值与业务规则交由调用方判断
   */
  async importFile<T>(cls: ClassConstructor<T>, fileStream: Readable): Promise<T[]> {
    const workbookReader = new Stream.WorkbookReader(fileStream, {
      sharedStrings: 'cache',
      hyperlinks: 'ignore',
      styles: 'ignore',
    })
    const keys = this.getKeys(cls)
    const result: T[] = []
    let rowCount = 0

    for await (const worksheetReader of workbookReader) {
      for await (const row of worksheetReader) {
        rowCount++

        // 跳过表头
        if (rowCount === 1) {
          continue
        }

        const obj: Record<string, any> = {}

        keys.forEach((key, index) => {
          obj[key] = Stream.getCellValue(Stream.getRowCell(row, index + 1))
        })

        // instanceToPlain 只返回普通对象，构造出来的实例已由 cls 保证形状
        result.push(instanceToPlain(Reflect.construct(cls, [obj]), {
          strategy: 'excludeAll',
          groups: [EXCEL_COLUMN_EXPOSE],
        }) as T)
      }
    }

    return result
  }

  /** 导出为流式响应：数据分批写入 PassThrough，返回 StreamableFile 供 Nest 直接下发 */
  exportFile(cls: ClassConstructor<any>, data: any[]) {
    const stream = new PassThrough()
    const streamableFileOptions = this.getStreamableFileOptions(cls)

    this.createWorkbook(stream, cls, data).catch((err) => {
      this.logger.error('导出大文件失败', err)
      stream.destroy(err)
    })

    return new StreamableFile(stream, streamableFileOptions)
  }

  /** 导入表头：与 importFile 的读取顺序一致 */
  getHeaders(cls: ClassConstructor<any>) {
    return this.getColumns(cls).map(column => column.header ?? column.key)
  }

  private async createWorkbook(stream: PassThrough, cls: ClassConstructor<any>, data: any[]) {
    const wb = new Stream.WorkbookWriter({
      stream,
      useSharedStrings: true,
      useStyles: false,
    })
    const { fileName, sheetName, sheetOptions } = this.getFileOptions(cls)
    const ws = Workbook.addWorksheet(wb, sheetName || this.defaultSheetName!, sheetOptions)
    const columns = this.getColumns(cls)
    const rows = this.getRows(cls, data)

    ws.columns = columns

    // 每 1000 行让出一次事件循环，避免大文件写入长时间阻塞
    const BATCH_SIZE = 1000
    const TOTAL_ROWS = rows.length

    this.logger.debug(`${fileName} 开始写入大文件流`)

    for (let i = 0; i < TOTAL_ROWS; i++) {
      Stream.commitRow(ws.addRow(rows[i])) // 立即提交该行

      // 每批数据处理后让出事件循环
      if (i % BATCH_SIZE === 0) {
        await new Promise(resolve => setImmediate(resolve))
      }
    }

    // 完成写入
    ws.commit()
    await wb.commit()
  }

  private getFileOptions(cls: ClassConstructor<any>): IExcelFileOptions {
    return Reflect.getMetadata(EXCEL_FILE_METADATA, cls)
  }

  private getColumns(cls: ClassConstructor<any>) {
    const columns: Record<string, any>[] = []
    const keys = this.getKeys(cls)

    for (const key of keys) {
      const item = Reflect.getMetadata(
        EXCEL_COLUMN_METADATA,
        cls.prototype,
        key,
      )

      if (item) {
        columns.push({ key, ...item })
      }
    }

    return columns
  }

  private getRows(cls: ClassConstructor<any>, data: any[]) {
    return data.map(v =>
      instanceToPlain(Reflect.construct(cls, [v]), {
        strategy: 'excludeAll',
        groups: [EXCEL_COLUMN_EXPOSE],
      }),
    )
  }

  private getKeys(cls: ClassConstructor<any>) {
    const instance = instanceToPlain(Reflect.construct(cls, []), {
      strategy: 'excludeAll',
      groups: [EXCEL_COLUMN_EXPOSE],
    })
    return Object.keys(instance)
  }

  private getStreamableFileOptions(cls: ClassConstructor<any>): StreamableFileOptions {
    const { fileName } = this.getFileOptions(cls)
    return {
      disposition: `attachment; filename=${encodeURIComponent(fileName || this.defaultFileName!)}`,
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }
  }

  private get defaultSheetName() {
    return isFunction(this.options.defaultSheetName)
      ? this.options.defaultSheetName()
      : this.options.defaultSheetName
  }

  private get defaultFileName() {
    return isFunction(this.options.defaultFileName)
      ? this.options.defaultFileName()
      : this.options.defaultFileName
  }
}
