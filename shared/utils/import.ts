/**
 * 导入失败明细
 */
export interface ImportFailureRow {
  /** Excel 行号（表头占第 1 行） */
  row: number
  reason: string
  /** 与导入表头顺序一致的原始单元格值 */
  values: string[]
}

/**
 * 构造导入失败明细
 *
 * @param index 数据数组下标（不含表头）
 * @param reason 失败原因
 * @param row 按导入 schema 顺序构造的行对象
 */
export function createImportFailure(index: number, reason: string, row: Record<string, unknown>): ImportFailureRow {
  return {
    row: index + 2,
    reason,
    values: Object.values(row).map(value => String(value ?? '')),
  }
}
