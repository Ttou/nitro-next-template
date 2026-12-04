import type { ImportTaskPayload } from '~server/modules/import-task/import-task.constant'
import type { ImportFailureRow } from '~shared/utils'
import { createEventStream, defineHandler, getQuery, HTTPError } from 'nitro/h3'
import { logger } from '~server/compat/logger'
import { ErrorEnum } from '~server/enums'
import { IMPORT_TASK_CHUNK_SIZE } from '~server/modules/import-task/import-task.constant'
import { deleteAppCache, getAppCache } from '~server/runtime/cache'
import { requireCurrentUser } from '~server/runtime/context'
import { requireLogin } from '~server/runtime/guards'
import { runImportChunk } from '~server/runtime/importers'

/** SSE 心跳间隔，避免代理断开长时间无输出的连接 */
const HEARTBEAT_INTERVAL = 15_000

/**
 * 订阅导入进度事件流
 *
 * 先校验任务归属并一次性消费，再按批导入并逐批推送进度，最后推送汇总结果。
 */
export default defineHandler({
  middleware: [
    requireLogin(),
  ],
  async handler(event) {
    const taskId = String(getQuery<{ taskId?: string }>(event).taskId ?? '')
    const task = await getAppCache<ImportTaskPayload>(`import-task:${taskId}`)

    if (!task || task.userId !== requireCurrentUser().id) {
      throw new HTTPError({
        status: 403,
        message: ErrorEnum.label(ErrorEnum.IMPORT_TASK_NOT_FOUND_ERROR),
      })
    }

    // 任务只允许消费一次，避免重复导入
    await deleteAppCache([`import-task:${taskId}`])

    const stream = createEventStream(event)
    let closed = false
    const heartbeat = setInterval(() => {
      void stream.pushComment('keep-alive').catch(() => {})
    }, HEARTBEAT_INTERVAL)
    stream.onClosed(() => {
      closed = true
      clearInterval(heartbeat)
    })

    void (async () => {
      try {
        const total = task.rows.length
        let processed = 0
        let success = 0
        let fail = 0
        const items: ImportFailureRow[] = []

        for (let offset = 0; offset < total; offset += IMPORT_TASK_CHUNK_SIZE) {
          if (closed) {
            return
          }

          const rows = task.rows.slice(offset, offset + IMPORT_TASK_CHUNK_SIZE)
          const result = await runImportChunk(task.module, rows)

          success += result.success
          fail += result.fail
          // 分批执行时失败行号会从每批重新计数，这里补回批次偏移
          items.push(...result.items.map(item => ({ ...item, row: item.row + offset })))
          processed += rows.length

          await stream.push({
            data: JSON.stringify({
              type: 'progress',
              processed,
              total,
              success,
              fail,
            }),
          })
        }

        await stream.push({
          data: JSON.stringify({
            type: 'result',
            result: {
              success,
              fail,
              headers: task.headers,
              items,
            },
          }),
        })
      }
      catch (error) {
        const message = error instanceof Error
          ? error.message
          : '导入失败'

        logger.warn(`导入任务执行失败：${message}`)
        await stream.push({
          data: JSON.stringify({ type: 'error', message }),
        }).catch(() => {})
      }
      finally {
        clearInterval(heartbeat)
        await stream.close().catch(() => {})
      }
    })()

    return stream
  },
})
