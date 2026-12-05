/**
 * 应用缓存：业务读写与监控页共用同一套键规则
 *
 * 键统一为 `${appName}:cache:{key}`；读取用 `destr` 反序列化，
 * 删除走 `UNLINK` 以免大键阻塞 Redis 主线程。
 */
import { destr } from 'destr'
import { resolve } from '~server/container'
import { AppConfigService } from '~server/container/infra/config'
import { RedisClient } from '~server/container/infra/redis'
import { logger } from '~server/lib/logger'

/** 与迁移前缓存实现一致：键前缀 `${appName}:cache` */
function cachePrefix() {
  return [resolve(AppConfigService).value.appName, 'cache'].join(':')
}

/** 拼接带全局前缀的完整缓存键，监控页按前缀扫描时也用它 */
export function cacheKey(key: string) {
  return [
    cachePrefix(),
    key,
  ].join(':')
}

/** 读取并反序列化缓存，未命中或读取失败时返回 null */
export async function getAppCache<T>(key: string) {
  try {
    return destr<T>(await resolve(RedisClient).client.get(cacheKey(key)))
  }
  catch (error) {
    logger.error(error, '缓存读取失败')
    return null
  }
}

/** 写入缓存；expire 直接作为 SETEX 秒数 */
export async function setAppCache(key: string, value: unknown, expire: number) {
  try {
    await resolve(RedisClient).client.setex(cacheKey(key), expire, JSON.stringify(value))
  }
  catch (error) {
    logger.error(error, '缓存设置失败')
  }
}

/** 批量删除缓存，使用 UNLINK 以非阻塞方式回收内存 */
export async function deleteAppCache(keys: string[]) {
  if (keys.length === 0) {
    return
  }

  try {
    await resolve(RedisClient).client.unlink(keys.map(cacheKey))
  }
  catch (error) {
    logger.error(error, '删除多个缓存失败')
  }
}

/** 单次 SCAN 建议返回量，减少大库下的往返次数 */
const SCAN_BATCH_HINT = 500

/** 按 pattern 扫描全部键；失败时记录日志并返回空数组 */
export async function scanCacheKeys(pattern: string) {
  try {
    let cursor = '0'
    const keys: string[] = []

    do {
      const [nextCursor, batch] = await resolve(RedisClient).client.scan(cursor, 'MATCH', pattern, 'COUNT', SCAN_BATCH_HINT)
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
async function getCacheEntries(keys: string[]) {
  const pipeline = resolve(RedisClient).client.pipeline()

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
export async function findCachePage(pattern: string, page: number, pageSize: number) {
  const allKeys = await scanCacheKeys(pattern)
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

  const prefix = `${cachePrefix()}:`
  const entries = await getCacheEntries(keys)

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
export async function clearCache() {
  try {
    const keys = await scanCacheKeys(cacheKey('*'))

    if (keys.length > 0) {
      await resolve(RedisClient).client.unlink(keys)
    }
  }
  catch (error) {
    logger.error(error, '清空缓存失败')
  }
}
