import type { AddWorksheetOptions, Column } from '@cj-tech-master/excelts'
import type { z } from 'zod'

/**
 * 表格文件配置
 */
export interface IExcelFileOptions {
  /**
   * 文件名
   */
  fileName?: string
  /**
   * 工作表名
   */
  sheetName?: string
  /**
   * 工作表配置
   */
  sheetOptions?: AddWorksheetOptions
}

/**
 * 表格列附加配置
 *
 * 按字段名声明 `key`、`header` 之外的列属性（列宽、样式等），
 * `key` 与 `header` 由 schema 推导，无需重复声明
 */
export type IExcelColumnsOptions = Record<string, Column['defn']>

/**
 * 表格定义
 *
 * 列顺序取自 schema 的字段顺序，表头取自字段的 `describe()`
 */
export interface IExcelDefinition<S extends z.ZodObject = z.ZodObject> extends IExcelFileOptions {
  /**
   * 列 schema
   */
  schema: S
  /**
   * 列附加配置
   */
  columns?: IExcelColumnsOptions
}

/**
 * 定义表格
 *
 * 列的顺序、表头与展示转换都由 zod schema 承担：
 * 字段顺序即列顺序，`describe()` 即表头，字段上的 `transform` 在导出时生效（如枚举值转标签）
 */
export function defineExcel<S extends z.ZodObject>(definition: IExcelDefinition<S>): IExcelDefinition<S> {
  return definition
}
