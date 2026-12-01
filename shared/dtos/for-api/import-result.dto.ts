/**
 * 导入任务的通用 DTO：失败明细、任务启动结果与导入结果汇总。
 */
import { z } from 'zod'
import { defineSchema, lazySchema } from '~shared/utils'

/**
 * 导入失败明细
 *
 * `values` 与导入表头顺序一致，便于前端直接回填为表格并下载。
 */
export const importFailureSchema = lazySchema(() => defineSchema(z.object({
  row: z.number().int().positive().describe('Excel 行号'),
  reason: z.string().describe('失败原因'),
  values: z.array(z.string()).describe('原始行数据（与导入表头顺序一致）'),
}), { id: 'ImportFailureDto' }))

export type ImportFailureDto = z.infer<ReturnType<typeof importFailureSchema>>

/**
 * 导入任务创建结果
 *
 * 文件解析后返回任务 ID，进度与结果通过 SSE 推送。
 */
export const importTaskStartResSchema = lazySchema(() => defineSchema(z.object({
  taskId: z.string().describe('导入任务 ID'),
}), { id: 'ImportTaskStartResDto' }))

export type ImportTaskStartResDto = z.infer<ReturnType<typeof importTaskStartResSchema>>

/**
 * 通用导入结果
 */
export function importResultSchema(id: string) {
  return lazySchema(() => defineSchema(z.object({
    success: z.number().describe('成功数'),
    fail: z.number().describe('失败数'),
    headers: z.array(z.string()).describe('导入表头'),
    items: z.array(importFailureSchema()).describe('失败明细'),
  }), { id }))
}
