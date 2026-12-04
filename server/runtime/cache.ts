import { destr } from 'destr'
import { getConfig } from '~server/compat/config'
import { logger } from '~server/compat/logger'
import { redisClient } from '~server/compat/redis'

/** 与 Nest 侧 CacheService 一致：键前缀 `${appName}:cache` */
function cachePrefix() {
  return [getConfig().appName, 'cache'].join(':')
}

function appCacheKey(key: string) {
  return [
    cachePrefix(),
    key,
  ].join(':')
}

/** 读取并反序列化缓存，未命中或读取失败时返回 null */
export async function getAppCache<T>(key: string) {
  try {
    return destr<T>(await redisClient.get(appCacheKey(key)))
  }
  catch (error) {
    logger.error(error, '缓存读取失败')
    return null
  }
}

/** 写入缓存；expire 沿用 Nest CacheService 语义，直接作为 SETEX 秒数 */
export async function setAppCache(key: string, value: unknown, expire: number) {
  try {
    await redisClient.setex(appCacheKey(key), expire, JSON.stringify(value))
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
    await redisClient.unlink(keys.map(appCacheKey))
  }
  catch (error) {
    logger.error(error, '删除多个缓存失败')
  }
}
