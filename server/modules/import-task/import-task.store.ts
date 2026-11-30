import type { ImportTaskModule, ImportTaskPayload } from './import-task.constant'
import { Injectable } from '@nestjs/common'
import { CacheService } from '~nestjs-modules/cache'
import { ContextService } from '~server/modules/context'
import { generateId } from '~shared/utils'
import { IMPORT_TASK_TTL } from './import-task.constant'

/**
 * 导入任务暂存
 *
 * 上传接口只负责解析文件并落库任务，进度接口再按任务 ID 消费，
 * 避免在单次请求里同步阻塞整个导入过程。
 */
@Injectable()
export class ImportTaskStoreService {
  constructor(
    private readonly cacheService: CacheService,
    private readonly contextService: ContextService,
  ) {}

  async create(module: ImportTaskModule, rows: Record<string, unknown>[], headers: string[]) {
    const taskId = generateId()
    const payload: ImportTaskPayload = {
      module,
      rows,
      headers,
      userId: this.contextService.getCurrentUser().id,
    }

    await this.cacheService.set(this.getKey(taskId), JSON.stringify(payload), IMPORT_TASK_TTL)

    return taskId
  }

  async get(taskId: string) {
    const value = await this.cacheService.get<string>(this.getKey(taskId))

    if (!value) {
      return null
    }

    try {
      return JSON.parse(value) as ImportTaskPayload
    }
    catch {
      return null
    }
  }

  async remove(taskId: string) {
    await this.cacheService.delete(this.getKey(taskId))
  }

  private getKey(taskId: string) {
    return `import-task:${taskId}`
  }
}
