/**
 * 应用缓存：业务读写与监控页共用同一套键规则
 *
 * 键统一为 `${appName}:cache:{key}`；读取用 `destr` 反序列化，
 * 删除走 `UNLINK` 以免大键阻塞 Redis 主线程。
 */
import type { StringValue } from 'ms'
import type { H3Event, Middleware } from 'nitro/h3'
import type { AppConfigService } from '~server/core/app-config'
import type { RedisClient } from '~server/core/redis'
import { destr } from 'destr'
import { Component } from '~server/container/component'
import { resolve } from '~server/container/registry'
import { parseMs } from '~shared/utils'

/** 单次 SCAN 建议返回量，减少大库下的往返次数 */
const SCAN_BATCH_HINT = 500

/**
 * 监控页扫描的键数上限。
 *
 * 监控页只做分页浏览，全 keyspace 扫描会阻塞 Redis；清空缓存等需要完整结果的调用显式传 Infinity。
 */
const SCAN_MAX_KEYS = 10_000

/** 业务缓存的默认命名空间：出现在监控页，且会被 clear() 清空 */
const DEFAULT_NAMESPACE = 'cache'

/** 键命名空间选项 */
export interface ICacheKeyOptions {
  /**
   * 键命名空间，默认 `cache`（业务缓存）。
   *
   * 限流计数、上传会话、导入任务这类一次性状态必须用独立命名空间：
   * 既不会出现在监控页的扫描结果里，也不会被「清空缓存」误删。
   */
  namespace?: string
}

/** 响应缓存中间件配置 */
export interface ICacheMiddlewareOptions {
  /**
   * 缓存键：固定字符串，或按请求构造。
   *
   * 必须覆盖影响响应的全部入参（中间件在 query/body 校验之前执行，取到的是原始值）；
   * 响应与登录用户相关时还要把用户 ID 拼进键里。
   */
  key: string | ((event: H3Event) => string)
  /** 有效期：秒数，或 `ms` 风格字符串（如 `'1d'`、`'5m'`） */
  ttl: number | StringValue
}

/** 只有普通 JSON 数据可进缓存：null / undefined 视为未命中，Response 与流不能安全序列化 */
function isCacheable(value: unknown): boolean {
  return value !== null
    && value !== undefined
    && !(value instanceof Response)
    && !(value instanceof ReadableStream)
}

/** 应用缓存：键规则、读写与监控页扫描 */
export class CacheService extends Component<{
  config: AppConfigService
  redis: RedisClient
}> {
  static override readonly key = 'cache'
  static override readonly order = 280

  /**
   * 响应缓存中间件：命中直接返回缓存值，未命中则执行 handler 并回填。
   *
   * 静态工厂只返回闭包，把 `resolve(CacheService)` 推迟到请求期（路由模块早于容器初始化加载）。
   * 在 handler 的 `middleware` 数组里引用即可，且必须排在权限校验之后：
   * 命中缓存时不会再执行权限中间件之后的任何逻辑，顺序颠倒会把缓存响应发给未授权请求。
   */
  static withCache(options: ICacheMiddlewareOptions): Middleware {
    return (event, next) => resolve(CacheService).serveCached(event, next, options)
  }

  /** 读取缓存、命中即返回，未命中则执行 next() 并按需回填 */
  async serveCached(event: H3Event, next: () => unknown, options: ICacheMiddlewareOptions): Promise<unknown> {
    const key = typeof options.key === 'function'
      ? options.key(event)
      : options.key
    const cached = await this.get(key)

    if (cached !== null) {
      return cached
    }

    const result = await next()

    // 只回填 2xx 的普通数据：抛错已由 await next() 冒泡，Response 与流无法安全存取
    if ((event.res.status ?? 200) < 400 && isCacheable(result)) {
      await this.set(key, result, typeof options.ttl === 'number'
        ? options.ttl
        : parseMs('seconds', options.ttl))
    }

    return result
  }

  /** 与迁移前缓存实现一致：键前缀 `${appName}:cache` */
  #prefix(namespace = DEFAULT_NAMESPACE): string {
    return [this.deps.config.value.appName, namespace].join(':')
  }

  /** 拼接带全局前缀的完整缓存键，监控页按前缀扫描时也用它 */
  buildKey(key: string, options?: ICacheKeyOptions): string {
    return [
      this.#prefix(options?.namespace),
      key,
    ].join(':')
  }

  /** 读取并反序列化缓存，未命中或读取失败时返回 null */
  async get<T>(key: string, options?: ICacheKeyOptions): Promise<T | null> {
    try {
      return destr<T>(await this.deps.redis.client.get(this.buildKey(key, options)))
    }
    catch (error) {
      this.logger.error(error, '缓存读取失败')
      return null
    }
  }

  /** 写入缓存；expire 直接作为 SETEX 秒数 */
  async set(key: string, value: unknown, expire: number, options?: ICacheKeyOptions): Promise<void> {
    try {
      await this.deps.redis.client.setex(this.buildKey(key, options), expire, JSON.stringify(value))
    }
    catch (error) {
      this.logger.error(error, '缓存设置失败')
    }
  }

  /** 批量删除缓存，使用 UNLINK 以非阻塞方式回收内存 */
  async delete(keys: string[], options?: ICacheKeyOptions): Promise<void> {
    if (keys.length === 0) {
      return
    }

    try {
      await this.deps.redis.client.unlink(keys.map(key => this.buildKey(key, options)))
    }
    catch (error) {
      this.logger.error(error, '删除多个缓存失败')
    }
  }

  /**
   * 原子认领：删除单个键并返回是否命中，先删到的一方获得所有权。
   *
   * 用于「一次性消费」场景（上传会话的 complete / abort）：并发请求里只有认领成功的一方继续，
   * 其余立即失败，避免两个调用方同时进入后续的合并、登记与对象删除。
   */
  async claim(key: string, options?: ICacheKeyOptions): Promise<boolean> {
    return (await this.deps.redis.client.unlink(this.buildKey(key, options))) > 0
  }

  /**
   * 计数器自增并返回自增后的值；首次自增时按 `ttlSeconds` 设置过期。
   *
   * 限流窗口靠它实现：过期时间只在第一次写入时设置，窗口内后续自增不会续期，
   * 计数到点自然归零。`ttlSeconds` 省略时键永不过期，调用方需自行删除。
   */
  async incr(key: string, ttlSeconds?: number, options?: ICacheKeyOptions): Promise<number> {
    const fullKey = this.buildKey(key, options)
    const value = await this.deps.redis.client.incr(fullKey)

    if (value === 1 && ttlSeconds !== undefined) {
      await this.deps.redis.client.expire(fullKey, ttlSeconds)
    }

    return value
  }

  /**
   * 剩余存活秒数，语义与 Redis TTL 一致：`-1` 永不过期、`-2` 键不存在。
   *
   * 不做归一化：锁定剩余时长、验证码有效期等判断都要区分「不存在」与「永不过期」。
   */
  async ttl(key: string, options?: ICacheKeyOptions): Promise<number> {
    return this.deps.redis.client.ttl(this.buildKey(key, options))
  }

  /**
   * 原子写入：键不存在时才写入并设置过期，返回是否写入成功。
   *
   * 发信冷却、一次性锁等「抢到才算」的语义用它实现，避免先查后写的竞态。
   */
  async setIfAbsent(key: string, value: unknown, ttlSeconds: number, options?: ICacheKeyOptions): Promise<boolean> {
    const result = await this.deps.redis.client.set(
      this.buildKey(key, options),
      JSON.stringify(value),
      'EX',
      ttlSeconds,
      'NX',
    )

    return result === 'OK'
  }

  /**
   * 原子取走：读取并删除同一个键，用于一次性令牌与任务元数据。
   *
   * 并发调用只有一个能拿到值，其余拿到 null，天然实现「只能消费一次」。
   */
  async getdel<T>(key: string, options?: ICacheKeyOptions): Promise<T | null> {
    const raw = await this.deps.redis.client.getdel(this.buildKey(key, options))

    return raw === null
      ? null
      : destr<T>(raw)
  }

  /** 写入 hash 并设置过期，用于上传会话等多字段状态；字段值必须是字符串 */
  async hset(key: string, fields: Record<string, string>, ttlSeconds?: number, options?: ICacheKeyOptions): Promise<void> {
    const fullKey = this.buildKey(key, options)
    const multi = this.deps.redis.client.multi().hset(fullKey, fields)

    if (ttlSeconds !== undefined) {
      multi.expire(fullKey, ttlSeconds)
    }

    await multi.exec()
  }

  /** 读取 hash，键不存在时返回 null（空 hash 与不存在无法区分，统一按不存在处理） */
  async hgetAll(key: string, options?: ICacheKeyOptions): Promise<Record<string, string> | null> {
    const fields = await this.deps.redis.client.hgetall(this.buildKey(key, options))

    return fields && Object.keys(fields).length > 0
      ? fields
      : null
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
        this.logger.warn(`SCAN 达到上限（${limit} 个键），结果不完整：${pattern}`)
      }

      return keys
    }
    catch (error) {
      this.logger.error(error, 'SCAN 操作失败')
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
      this.logger.error('缓存 pipeline 未返回结果')
      return []
    }

    const now = Date.now()
    const entries: { key: string, ttl: number | null }[] = []

    keys.forEach((key, index) => {
      const [getError] = results[index * 2] ?? []
      const [ttlError, ttl] = results[index * 2 + 1] ?? []

      if (getError || ttlError) {
        this.logger.error(getError ?? ttlError, `读取缓存失败：${key}`)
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
      const keys = await this.scanKeys(this.buildKey('*'), Number.POSITIVE_INFINITY)

      if (keys.length > 0) {
        await this.deps.redis.client.unlink(keys)
      }
    }
    catch (error) {
      this.logger.error(error, '清空缓存失败')
    }
  }
}
