import type { IExcelColumnOptions, IExcelFileOptions } from './excel.interface'
import { applyDecorators } from '@nestjs/common'
import { Expose } from 'class-transformer'
import 'reflect-metadata'

/**
 * 表格文件装饰器标识
 */
export const EXCEL_FILE_METADATA = 'excel:file'

/**
 * 声明 Excel 文件配置（文件名、工作表名）
 */
export function ExcelFile(options?: IExcelFileOptions) {
  return applyDecorators(
    Reflect.metadata(EXCEL_FILE_METADATA, options),
  )
}

/**
 * 表格列装饰器标识
 */
export const EXCEL_COLUMN_METADATA = 'excel:column'

/**
 * 表格列序列化群组名
 */
export const EXCEL_COLUMN_EXPOSE = 'excel:column:expose'

/**
 * 声明 Excel 列配置（表头、列宽、样式等）
 *
 * 同时把字段加入 `excel:column:expose` 序列化分组，
 * 导出时只输出带该装饰器的字段，且顺序与类字段声明顺序一致。
 */
export function ExcelColumn(options?: IExcelColumnOptions) {
  return applyDecorators(
    Reflect.metadata(EXCEL_COLUMN_METADATA, options),
    Expose({
      groups: [EXCEL_COLUMN_EXPOSE],
    }),
  )
}
