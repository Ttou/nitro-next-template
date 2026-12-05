/**
 * 应用缓存：业务读写与监控页共用同一套键规则
 *
 * 键统一为 `${appName}:cache:{key}`；读取用 `destr` 反序列化，
 * 删除走 `UNLINK` 以免大键阻塞 Redis 主线程。
 */
import type { AppConfigService } from '~server/container/infra/config'
import type { RedisClient } from '~server/container/infra/redis'
import { destr } from 'destr'
import { Component } from '~server/container/component'
import { logger } from '~server/lib/logger'

/** 单次 SCAN 建议返回量，减少大库下的往返次数 */
const SCAN_BATCH_HINT = 500

/** 应用缓存：键规则、读写与监控页扫描 */
export class CacheService extends Component<{
  config: AppConfigService
  redis: RedisClient
}> {
  static override readonly key = 'cache'
  static override readonly order = 280

  /** 与迁移前缓存实现一致：键前缀 `${appName}:cache` */
  #prefix(): string {
    return [this.deps.config.value.appName, 'cache'].join(':')
  }

  /** 拼接带全局前缀的完整缓存键，监控页按前缀扫描时也用它 */
  key(key: string): string {
    return [
      this.#prefix(),
      key,
    ].join(':')
  }

  /** 读取并反序列化缓存，未命中或读取失败时返回 null */
  async get<T>(key: string): Promise<T | null> {
    try {
      return destr<T>(await this.deps.redis.client.get(this.key(key)))
    }
    catch (error) {
      logger.error(error, '缓存读取失败')
      return null
    }
  }

  /** 写入缓存；expire 直接作为 SETEX 秒数 */
  async set(key: string, value: unknown, expire: number): Promise<void> {
    try {
      await this.deps.redis.client.setex(this.key(key), expire, JSON.stringify(value))
    }
    catch (error) {
      logger.error(error, '缓存设置失败')
    }
  }

  /** 批量删除缓存，使用 UNLINK 以非阻塞方式回收内存 */
  async delete(keys: string[]): Promise<void> {
    if (keys.length === 0) {
      return
    }

    try {
      await this.deps.redis.client.unlink(keys.map(key => this.key(key)))
    }
    catch (error) {
      logger.error(error, '删除多个缓存失败')
    }
  }

  /** 按 pattern 扫描全部键；失败时记录日志并返回空数组 */
  async scanKeys(pattern: string): Promise<string[]> {
    try {
      let cursor = '0'
      const keys: string[] = []

      do {
        const [nextCursor, batch] = await this.deps.redis.client.scan(cursor, 'MATCH', pattern, 'COUNT', SCAN_BATCH_HINT)
        cursor = nextCursor
        keys.push(...batch)
      } while (cursor !== '0')

      return keys
    }
    catch (error) {
      logger.error(error, 'SCAN 操作失败')
      return []
    }
  }

  /** pipeline 批量取值与 TTL，TTL 换算为毫秒时间戳 */
  async #getEntries(keys: string[]) {
    const pipeline = this.deps.redis.client.pipeline()

    for (const key of keys) {
      pipeline.get(key)
      pipeline.ttl(key)
    }

    const results = await pipeline.exec()

    return keys.map((key, index) => ({
      key,
      ttl: Date.now() + Number(results?.[index * 2 + 1]?.[1] ?? 0) * 1000,
    }))
  }

  /** 分页返回键与毫秒级过期时间戳，键名去掉全局前缀 */
  async findPage(pattern: string, page: number, pageSize: number) {
    const allKeys = await this.scanKeys(pattern)
    const start = (page - 1) * pageSize
    const keys = allKeys.slice(start, start + pageSize)

    if (keys.length === 0) {
      return {
        data: [],
        page,
        pageSize,
        total: allKeys.length,
      }
    }

    const prefix = `${this.#prefix()}:`
    const entries = await this.#getEntries(keys)

    return {
      data: entries.map(item => ({
        key: item.key.replace(prefix, ''),
        ttl: item.ttl,
      })),
      page,
      pageSize,
      total: allKeys.length,
    }
  }

  /** 按前缀扫描并清空本模块写入的全部缓存 */
  async clear(): Promise<void> {
    try {
      const keys = await this.scanKeys(this.key('*'))

      if (keys.length > 0) {
        await this.deps.redis.client.unlink(keys)
      }
    }
    catch (error) {
      logger.error(error, '清空缓存失败')
    }
  }
}
