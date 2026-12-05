import type { AppConfigService } from '~server/container/infra/config'
import type { RedisClient } from '~server/container/infra/redis'
import { Buffer } from 'node:buffer'
import { destr } from 'destr'
import { IMPORT_TASK_PREFIX } from '~server/constants'
import { Component } from '~server/container/component'
import { logger } from '~server/lib/logger'
import { deleteObjects, getObjectBuffer, putObject } from '~server/lib/s3'
import { generateId, parseMs } from '~shared/utils'

/**
 * 导入任务：元数据进 Redis，行数据进对象存储
 *
 * 一张 20MB 的 xlsx 解析后可能是几十 MB 的 JSON，整体塞进单个 Redis 值会长时间占用内存、
 * 并在序列化时阻塞事件循环。这里把行数据落到对象存储的 `tmp/imports/`，
 * Redis 只留一份带 TTL 的元数据，消费时再取回。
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

/** 导入任务的保留时间，超时未消费自动失效 */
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

/** 元数据：行数据本身不在 Redis 里，只记对象键与行数 */
interface ImportTaskMeta {
  module: ImportTaskModule
  headers: string[]
  userId: string
  total: number
  rowsKey: string
}

/** TTL 字符串经 ms 解析为秒后作为 EX 参数 */
const IMPORT_TASK_TTL_SECONDS = parseMs('seconds', IMPORT_TASK_TTL)

/** 导入任务：创建与一次性消费，行数据落对象存储 */
export class ImportTaskService extends Component<{
  config: AppConfigService
  redis: RedisClient
}> {
  static override readonly key = 'importTask'
  static override readonly order = 370

  /**
   * 元数据键：独立于业务缓存命名空间，避免出现在缓存管理里被误清。
   *
   * 键里带归属用户：非本人即使拿到 taskId 也构造不出该键，消费请求会直接落空，
   * 归属校验因此天然先于「取走元数据 + 删除行数据」发生。
   */
  #metaKey(taskId: string, userId: string): string {
    return `${this.deps.config.value.appName}:import-task:${userId}:${taskId}`
  }

  /** 创建导入任务：行数据写对象存储，元数据写 Redis，任务绑定当前用户 */
  async create(
    module: ImportTaskModule,
    rows: Record<string, unknown>[],
    headers: string[],
    userId: string,
  ) {
    const taskId = generateId()
    const rowsKey = `${IMPORT_TASK_PREFIX}${taskId}.json`

    await putObject(rowsKey, Buffer.from(JSON.stringify(rows)), 'application/json')

    const meta: ImportTaskMeta = {
      module,
      headers,
      userId,
      total: rows.length,
      rowsKey,
    }

    await this.deps.redis.client.set(
      this.#metaKey(taskId, userId),
      JSON.stringify(meta),
      'EX',
      IMPORT_TASK_TTL_SECONDS,
    )

    return taskId
  }

  /**
   * 一次性消费任务：先只读校验归属，再原子取走元数据，行数据读完即删。
   *
   * 归属校验必须先于任何删除动作：任务不存在、已被消费或不属于该用户时，
   * 直接返回 undefined，不取走元数据、不读也不删对象存储上的行数据，
   * 所有者仍可正常消费。校验通过后用 GETDEL 原子取走元数据，
   * 保证同一个任务不会被两个 SSE 连接同时消费；读对象失败时保留对象，
   * 由孤儿清理任务按保留期回收。
   */
  async consume(taskId: string, userId: string): Promise<ImportTaskPayload | undefined> {
    const key = this.#metaKey(taskId, userId)
    const redis = this.deps.redis.client
    const peeked = destr<ImportTaskMeta>(await redis.get(key))

    if (!peeked?.rowsKey || peeked.userId !== userId) {
      return undefined
    }

    const raw = await redis.getdel(key)

    if (!raw) {
      return undefined
    }

    const meta = destr<ImportTaskMeta>(raw)

    if (!meta?.rowsKey) {
      return undefined
    }

    const text = (await getObjectBuffer(meta.rowsKey)).toString('utf8')

    await deleteObjects(meta.rowsKey).catch((error) => {
      logger.warn(error, `导入任务行数据清理失败：${meta.rowsKey}`)
    })

    return {
      module: meta.module,
      rows: destr<Record<string, unknown>[]>(text) ?? [],
      headers: meta.headers,
      userId: meta.userId,
    }
  }
}
