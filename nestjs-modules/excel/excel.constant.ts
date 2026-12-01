import type { ExcelModuleOptions } from './excel.interface'

/**
 * 表格模块的默认配置。
 */

/** 未指定工作表名与文件名时的兜底值；文件名用时间戳避免导出冲突 */
export const defaultOptions: ExcelModuleOptions = {
  defaultSheetName: 'Sheet1',
  defaultFileName: () => `${Date.now()}.xlsx`,
}
