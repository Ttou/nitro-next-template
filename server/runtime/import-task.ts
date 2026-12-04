import { setAppCache } from '~server/runtime/cache'
import { generateId, parseMs } from '~shared/utils'

/**
 * 导入任务相关的常量与类型：可导入的业务模块、缓存有效期与分片大小
 */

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
  /** 导入所属业务模块，决定消费时调用的服务 */
  module: ImportTaskModule
  /** 解析后的 Excel 数据行 */
  rows: Record<string, unknown>[]
  /** 导入表头，用于回传失败明细 */
  headers: string[]
  /** 创建任务（上传文件）的用户，仅本人可消费该任务 */
  userId: string
}

/** TTL 字符串经 ms 解析后直接作为 SETEX 秒数 */
const IMPORT_TASK_TTL_SECONDS = parseMs('milliseconds', IMPORT_TASK_TTL)

/** 创建导入任务并暂存到缓存，任务绑定当前用户，供 SSE 接口消费 */
export async function createImportTask(
  module: ImportTaskModule,
  rows: Record<string, unknown>[],
  headers: string[],
  userId: string,
) {
  const taskId = generateId()
  const payload: ImportTaskPayload = {
    module,
    rows,
    headers,
    userId,
  }

  await setAppCache(`import-task:${taskId}`, payload, IMPORT_TASK_TTL_SECONDS)

  return taskId
}
