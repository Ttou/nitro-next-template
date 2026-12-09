import type { MessageEvent } from '@nestjs/common'
import type { Observable } from 'rxjs'
import type { ImportTaskModule } from '~server/modules/import-task'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemConfigSerDto } from '../config/config.excel'
import type { ImportSystemDeptSerDto } from '../dept/dept.excel'
import type { ImportSystemDictDataSerDto } from '../dict/data/data.excel'
import type { ImportSystemDictTypeSerDto } from '../dict/type/type.excel'
import type { ImportSystemPostSerDto } from '../post/post.excel'
import type { ImportSystemRoleSerDto } from '../role/role.excel'
import type { ImportSystemUserSerDto } from '../user/user.excel'
import { Injectable, Logger } from '@nestjs/common'
import { Observable as RxObservable } from 'rxjs'
import { ErrorEnum } from '~server/constants'
import { ContextService } from '~server/modules/context'
import { IMPORT_TASK_CHUNK_SIZE, ImportTaskStoreService } from '~server/modules/import-task'
import { SystemConfigService } from '../config/config.service'
import { SystemDeptService } from '../dept/dept.service'
import { SystemDictDataService } from '../dict/data/data.service'
import { SystemDictTypeService } from '../dict/type/type.service'
import { SystemPostService } from '../post/post.service'
import { SystemRoleService } from '../role/role.service'
import { SystemUserService } from '../user/user.service'

interface ChunkResult {
  success: number
  fail: number
  /** 失败行信息，row 为该批内的行号 */
  items: ImportFailureRow[]
}

/** SSE 心跳间隔，避免代理断开长时间无输出的连接 */
const HEARTBEAT_INTERVAL = 15_000

/**
 * 导入进度推送
 *
 * 任务按批执行，每批结束后推送一次进度，全部完成后推送导入结果。
 */
@Injectable()
export class ImportTaskService {
  private readonly logger = new Logger(ImportTaskService.name)

  constructor(
    private readonly importTaskStoreService: ImportTaskStoreService,
    private readonly contextService: ContextService,
    private readonly systemConfigService: SystemConfigService,
    private readonly systemDeptService: SystemDeptService,
    private readonly systemDictDataService: SystemDictDataService,
    private readonly systemDictTypeService: SystemDictTypeService,
    private readonly systemPostService: SystemPostService,
    private readonly systemRoleService: SystemRoleService,
    private readonly systemUserService: SystemUserService,
  ) {}

  /**
   * 以 SSE 形式推送导入进度：先校验任务归属并一次性消费（删除）任务，
   * 再按批导入并逐批推送进度，最后推送汇总结果；期间定时发送心跳避免连接超时。
   */
  stream(taskId: string): Observable<MessageEvent> {
    return new RxObservable<MessageEvent>((subscriber) => {
      const heartbeat = setInterval(() => {
        if (!subscriber.closed) {
          subscriber.next({ comment: 'keep-alive' })
        }
      }, HEARTBEAT_INTERVAL)

      void (async () => {
        try {
          const task = await this.importTaskStoreService.get(taskId ?? '')

          if (!task || task.userId !== this.contextService.getCurrentUser().id) {
            throw new Error(ErrorEnum.label(ErrorEnum.IMPORT_TASK_NOT_FOUND_ERROR))
          }

          // 任务只允许消费一次，避免重复导入
          await this.importTaskStoreService.remove(taskId)

          const total = task.rows.length
          let processed = 0
          let success = 0
          let fail = 0
          const items: ImportFailureRow[] = []

          for (let offset = 0; offset < total; offset += IMPORT_TASK_CHUNK_SIZE) {
            if (subscriber.closed) {
              return
            }

            const rows = task.rows.slice(offset, offset + IMPORT_TASK_CHUNK_SIZE)
            const result = await this.runChunk(task.module, rows)

            success += result.success
            fail += result.fail
            // 分批执行时失败行号会从每批重新计数，这里补回批次偏移
            items.push(...result.items.map(item => ({ ...item, row: item.row + offset })))
            processed += rows.length

            subscriber.next({
              data: {
                type: 'progress',
                processed,
                total,
                success,
                fail,
              },
            })
          }

          subscriber.next({
            data: {
              type: 'result',
              result: {
                success,
                fail,
                headers: task.headers,
                items,
              },
            },
          })
          subscriber.complete()
        }
        catch (error) {
          const message = error instanceof Error
            ? error.message
            : '导入失败'

          this.logger.warn(`导入任务执行失败：${message}`)
          subscriber.next({
            data: { type: 'error', message },
          })
          subscriber.complete()
        }
        finally {
          clearInterval(heartbeat)
        }
      })()

      return () => clearInterval(heartbeat)
    })
  }

  /** 按模块分发到对应业务服务的导入实现，各实现自行处理行级失败 */
  private async runChunk(module: ImportTaskModule, rows: Record<string, unknown>[]): Promise<ChunkResult> {
    switch (module) {
      case 'config':
        return await this.systemConfigService.importTemplate(rows as ImportSystemConfigSerDto[])
      case 'dept':
        return await this.systemDeptService.importTemplate(rows as ImportSystemDeptSerDto[])
      case 'dict-type':
        return await this.systemDictTypeService.importTemplate(rows as ImportSystemDictTypeSerDto[])
      case 'dict-data':
        return await this.systemDictDataService.importTemplate(rows as ImportSystemDictDataSerDto[])
      case 'post':
        return await this.systemPostService.importTemplate(rows as ImportSystemPostSerDto[])
      case 'role':
        return await this.systemRoleService.importTemplate(rows as ImportSystemRoleSerDto[])
      case 'user':
        return await this.systemUserService.importTemplate(rows as ImportSystemUserSerDto[])
      default:
        throw new Error(`不支持的导入模块：${module}`)
    }
  }
}
