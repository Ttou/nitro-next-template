import type { ImportTaskModule, ImportTaskPayload } from '~server/modules/import-task/import-task.constant'
import { IMPORT_TASK_TTL } from '~server/modules/import-task/import-task.constant'
import { setAppCache } from '~server/runtime/cache'
import { generateId, parseMs } from '~shared/utils'

/** 与 Nest CacheService 一致：TTL 字符串经 ms 解析后直接作为 SETEX 秒数 */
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

  // Nest 侧读取时会再 JSON.parse 一次，这里保持同样的双层编码
  await setAppCache(`import-task:${taskId}`, JSON.stringify(payload), IMPORT_TASK_TTL_SECONDS)

  return taskId
}
