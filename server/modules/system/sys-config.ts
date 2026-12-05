/**
 * 系统参数读取
 *
 * 登录、验证码、密码策略等热路径都会读参数，这里按 `sys_config:{configKey}` 走 Redis 缓存，
 * 与 `/system/config/findByKey` 共用同一个键：参数更新/删除时已有的失效逻辑对两者同时生效。
 */
import { and, eq } from 'drizzle-orm'
import { sysConfig } from '~db/schema'
import { systemConfigCacheKey } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { YesOrNoEnum } from '~shared/enums'
import { parseMs } from '~shared/utils'
import { getAppCache, setAppCache } from './cache'

/** 参数缓存有效期，仅作兜底：写操作会主动清除对应键 */
export const SYS_CONFIG_CACHE_TTL_SECONDS = parseMs('seconds', '1d')

export type SysConfigRow = typeof sysConfig.$inferSelect

/** 读取单条未删除的参数行，未命中时回填缓存 */
export async function getSysConfigRow(configKey: string): Promise<SysConfigRow | undefined> {
  const cacheKey = systemConfigCacheKey(configKey)
  const cached = await getAppCache<SysConfigRow>(cacheKey)

  if (cached) {
    return cached
  }

  const [row] = await resolve(Database).client.select().from(sysConfig).where(and(
    eq(sysConfig.configKey, configKey),
    eq(sysConfig.isDelete, YesOrNoEnum.NO),
  )).limit(1)

  if (row) {
    await setAppCache(cacheKey, row, SYS_CONFIG_CACHE_TTL_SECONDS)
  }

  return row
}

/** 读取参数值，参数缺失或已删除时返回 undefined */
export async function getSysConfigValue(configKey: string) {
  return (await getSysConfigRow(configKey))?.configValue
}
