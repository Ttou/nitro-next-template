import { destr } from 'destr'
import { getConfig } from '~server/compat/config'
import { logger } from '~server/compat/logger'
import { redisClient } from '~server/compat/redis'

/** 与 Nest 侧 CacheModule 一致：键前缀 `${appName}:cache` */
function cachePrefix() {
  return [getConfig().appName, 'cache'].join(':')
}

/** 拼接带全局前缀的完整缓存键 */
export function cacheKey(key: string) {
  return [
    cachePrefix(),
    key,
  ].join(':')
}

/** 按 pattern 扫描全部键；失败时记录日志并返回空数组 */
export async function scanCacheKeys(pattern: string) {
  try {
    let cursor = '0'
    const keys: string[] = []

    do {
      const [nextCursor, batch] = await redisClient.scan(cursor, 'MATCH', pattern)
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
  const values = await getCacheValues(keys)

  return {
    data: values.map(item => ({
      key: item.key.replace(prefix, ''),
      ttl: item.ttl,
    })),
    page,
    pageSize,
    total: allKeys.length,
  }
}

/** 读取并反序列化缓存，未命中或读取失败时返回 null */
export async function getCacheValue(key: string) {
  try {
    return destr(await redisClient.get(cacheKey(key)))
  }
  catch (error) {
    logger.error(error, '缓存读取失败')
    return null
  }
}

/** 批量删除，使用 UNLINK 以非阻塞方式回收内存 */
export async function deleteCacheKeys(keys: string[]) {
  if (keys.length === 0) {
    return
  }

  try {
    await redisClient.unlink(keys.map(cacheKey))
  }
  catch (error) {
    logger.error(error, '删除多个缓存失败')
  }
}

/** 按前缀扫描并清空本模块写入的全部缓存 */
export async function clearCache() {
  try {
    const keys = await scanCacheKeys(cacheKey('*'))

    if (keys.length > 0) {
      await redisClient.unlink(keys)
    }
  }
  catch (error) {
    logger.error(error, '清空缓存失败')
  }
}

/** pipeline 批量取值与 TTL，TTL 换算为毫秒时间戳 */
async function getCacheValues(keys: string[]) {
  const pipeline = redisClient.pipeline()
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
