import type { Redis } from 'ioredis'
import type { StringValue } from 'ms'
import type { CacheModuleOptions } from './cache.interface'
import { Inject, Injectable, Logger } from '@nestjs/common'
import { destr } from 'destr'
import { parseMs } from '~shared/utils'
import { CACHE_REDIS, defaultOptions } from './cache.constant'
import { MODULE_OPTIONS_TOKEN } from './cache.module-define'

/**
 * 缓存服务：封装基于 Redis 的读写，键统一加 keyPrefix 前缀；
 * 所有操作内部捕获异常并记录日志，失败时返回空值而不向上抛出
 */
@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name)
  private options: CacheModuleOptions

  constructor(
    @Inject(CACHE_REDIS) private redisClient: Redis,
    @Inject(MODULE_OPTIONS_TOKEN) private moduleOptions: CacheModuleOptions,
  ) {
    this.options = Object.assign({}, defaultOptions, this.moduleOptions)
  }

  /** 写入缓存：expire 为数字时按毫秒，字符串按 ms 格式解析，缺省走模块配置 */
  async set(key: string, value: number | string, expire?: number | StringValue) {
    try {
      const parsedKey = this.getKey(key)
      const parsedTTL = typeof expire === 'number'
        ? expire
        : parseMs('milliseconds', expire ?? this.options.expire!)
      const parsedValue = JSON.stringify(value)
      await this.redisClient.setex(parsedKey, parsedTTL, parsedValue)
    }
    catch (error) {
      this.logger.error(`缓存设置失败: ${error}`)
    }
  }

  /**
   * 仅当键不存在时写入，返回是否由本次请求写入。
   *
   * Redis 异常时放行（返回 true），避免幂等能力故障阻断主流程；
   * 需要强一致的场景应在业务层再做一次数据库兜底。
   */
  async setIfAbsent(key: string, value: number | string, expire?: number | StringValue) {
    try {
      const parsedKey = this.getKey(key)
      const parsedTTL = typeof expire === 'number'
        ? expire
        : parseMs('milliseconds', expire ?? this.options.expire!)
      const parsedValue = JSON.stringify(value)
      const result = await this.redisClient.set(parsedKey, parsedValue, 'PX', parsedTTL, 'NX')

      return result === 'OK'
    }
    catch (error) {
      this.logger.error(`缓存占位失败: ${error}`)
      return true
    }
  }

  /** 读取并反序列化缓存，未命中或读取失败时返回 null */
  async get<T>(key: string) {
    try {
      const parsedKey = this.getKey(key)
      const value = await this.redisClient.get(parsedKey)
      return destr<T>(value)
    }
    catch (error) {
      this.logger.error(`缓存缓存失败: ${error}`)
      return null
    }
  }

  /** 删除单个缓存键 */
  async delete(key: string) {
    try {
      const parsedKey = this.getKey(key)
      await this.redisClient.del(parsedKey)
    }
    catch (error) {
      this.logger.error(`删除缓存失败: ${error}`)
    }
  }

  /** 批量删除，使用 UNLINK 以非阻塞方式回收内存 */
  async deleteMany(keys: string[]) {
    try {
      if (!Array.isArray(keys) || keys.length === 0) {
        return
      }

      const parsedKeys = keys.map(key => this.getKey(key))
      await this.redisClient.unlink(parsedKeys)
    }
    catch (error) {
      this.logger.error(`删除多个缓存失败: ${error}`)
    }
  }

  /** 按前缀扫描并清空本模块写入的全部缓存 */
  async clear() {
    try {
      const pattern = this.getKey('*')
      const keys = await this.scanKeys(pattern)

      if (keys.length === 0) {
        return
      }

      await this.redisClient.unlink(keys)
    }
    catch (error) {
      this.logger.error(`清空缓存失败: ${error}`)
    }
  }

  /** 游标扫描匹配 pattern 的全部键 */
  private async scanKeys(pattern: string): Promise<string[]> {
    let cursor = '0'
    const keys: string[] = []

    do {
      const [nextCursor, batch] = await this.redisClient.scan(
        cursor,
        'MATCH',
        pattern,
      )

      cursor = nextCursor
      keys.push(...batch)
    } while (cursor !== '0')

    return keys
  }

  /** 拼接带前缀的完整缓存键 */
  getKey(key: string) {
    return [this.options.keyPrefix!, key].join(':')
  }
}
