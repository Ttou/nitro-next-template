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

/**
 * 监控页扫描的键数上限。
 *
 * 监控页只做分页浏览，全 keyspace 扫描会阻塞 Redis；清空缓存等需要完整结果的调用显式传 Infinity。
 */
const SCAN_MAX_KEYS = 10_000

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

  /**
   * 按 pattern 扫描键；失败时记录日志并返回空数组。
   *
   * 默认最多扫 `SCAN_MAX_KEYS` 个键，达到上限即停止并告警，避免监控页拖垮 Redis；
   * 需要完整结果（如清空缓存）时显式传 `Number.POSITIVE_INFINITY`。
   */
  async scanKeys(pattern: string, limit = SCAN_MAX_KEYS): Promise<string[]> {
    try {
      let cursor = '0'
      const keys: string[] = []

      do {
        const [nextCursor, batch] = await this.deps.redis.client.scan(cursor, 'MATCH', pattern, 'COUNT', SCAN_BATCH_HINT)
        cursor = nextCursor
        keys.push(...batch)
      } while (cursor !== '0' && keys.length < limit)

      if (cursor !== '0' && keys.length >= limit) {
        logger.warn(`SCAN 达到上限（${limit} 个键），结果不完整：${pattern}`)
      }

      return keys
    }
    catch (error) {
      logger.error(error, 'SCAN 操作失败')
      return []
    }
  }

  /**
   * pipeline 批量取值与 TTL，TTL 换算为毫秒时间戳。
   *
   * TTL 为 -1（永不过期）时返回 null；读取失败或键在扫描后已被删除（-2）的条目直接丢弃，
   * 不让整批 TTL 被当成 0，也不把「读不到」显示成「永不过期」。
   */
  async #getEntries(keys: string[]) {
    const pipeline = this.deps.redis.client.pipeline()

    for (const key of keys) {
      pipeline.get(key)
      pipeline.ttl(key)
    }

    const results = await pipeline.exec()

    if (!results) {
      logger.error('缓存 pipeline 未返回结果')
      return []
    }

    const now = Date.now()
    const entries: { key: string, ttl: number | null }[] = []

    keys.forEach((key, index) => {
      const [getError] = results[index * 2] ?? []
      const [ttlError, ttl] = results[index * 2 + 1] ?? []

      if (getError || ttlError) {
        logger.error(getError ?? ttlError, `读取缓存失败：${key}`)
        return
      }

      const seconds = Number(ttl ?? 0)

      // 键在扫描与取值之间被删除
      if (seconds === -2) {
        return
      }

      entries.push({
        key,
        ttl: seconds < 0
          ? null
          : now + seconds * 1000,
      })
    })

    return entries
  }

  /** 分页返回键与毫秒级过期时间戳（永不过期为 null），键名去掉全局前缀 */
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
      // 清空必须扫完整个前缀，不能受监控页的扫描上限约束
      const keys = await this.scanKeys(this.key('*'), Number.POSITIVE_INFINITY)

      if (keys.length > 0) {
        await this.deps.redis.client.unlink(keys)
      }
    }
    catch (error) {
      logger.error(error, '清空缓存失败')
    }
  }
}
