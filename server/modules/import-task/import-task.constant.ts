/** 支持导入进度的业务模块 */
export const IMPORT_TASK_MODULES = [
  'config',
  'dept',
  'dict-type',
  'dict-data',
  'post',
  'role',
  'user',
] as const

export type ImportTaskModule = typeof IMPORT_TASK_MODULES[number]

/** 导入任务在缓存中的保留时间，超时未消费自动失效 */
export const IMPORT_TASK_TTL = '30m'

/** 单批处理行数，批次之间推送一次进度 */
export const IMPORT_TASK_CHUNK_SIZE = 100

export interface ImportTaskPayload {
  module: ImportTaskModule
  rows: Record<string, unknown>[]
  headers: string[]
  /** 创建任务（上传文件）的用户，仅本人可消费该任务 */
  userId: string
}
