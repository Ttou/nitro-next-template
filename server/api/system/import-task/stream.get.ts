import type { ImportFailureRow } from '~shared/utils'
import { defineHandler, EventStream, getQuery, HTTPError } from 'nitro/h3'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { LoggerService } from '~server/container/infra/logger'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { IMPORT_TASK_CHUNK_SIZE, ImportTaskService } from '~server/container/modules/import/import-task'
import { ImporterService } from '~server/container/modules/import/importers'

/** SSE 心跳间隔，避免代理断开长时间无输出的连接 */
const HEARTBEAT_INTERVAL = 15_000

/**
 * 订阅导入进度事件流
 *
 * 先校验任务归属并一次性消费（元数据校验后 GETDEL + 行数据取自对象存储），
 * 再按批导入并逐批推送进度，最后推送汇总结果。
 * 归属校验在消费动作之前，非本人的请求不会取走或删除任何任务数据。
 */
export default defineHandler({
  async handler(event) {
    const taskId = String(getQuery<{ taskId?: string }>(event).taskId ?? '')
    const task = await resolve(ImportTaskService).consume(taskId, resolve(RequestContext).requireCurrentUser().id)

    if (!task) {
      throw new HTTPError({
        status: 403,
        message: ErrorEnum.label(ErrorEnum.IMPORT_TASK_NOT_FOUND_ERROR),
      })
    }

    const stream = new EventStream(event)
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
          const result = await resolve(ImporterService).runChunk(task.module, rows)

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

        resolve(LoggerService).for('import-task-stream').warn(`导入任务执行失败：${message}`)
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
