import type { CacheService } from '~server/core/cache'
/**
 * 系统参数读取
 *
 * 登录、验证码、密码策略等热路径都会读参数，这里按 `sys_config:{configKey}` 走 Redis 缓存，
 * 与 `/system/config/findByKey` 共用同一个键：参数更新/删除时已有的失效逻辑对两者同时生效。
 */
import type { Database } from '~server/core/database'
import { and, eq } from 'drizzle-orm'
import { sysConfig } from '~db/schema'
import { Component } from '~server/container/component'
import { systemConfigCacheKey } from '~server/core/constants/enums'
import { YesOrNoEnum } from '~shared/enums'
import { parseMs } from '~shared/utils'

/** 参数缓存有效期，仅作兜底：写操作会主动清除对应键 */
export const SYS_CONFIG_CACHE_TTL_SECONDS = parseMs('seconds', '1d')

export type ISysConfigRow = typeof sysConfig.$inferSelect

/** 系统参数：读取与缓存回填 */
export class SysConfigService extends Component<{ db: Database, cache: CacheService }> {
  static override readonly key = 'sysConfig'
  static override readonly order = 290

  /** 读取单条未删除的参数行，未命中时回填缓存 */
  async getRow(configKey: string): Promise<ISysConfigRow | undefined> {
    const cacheKey = systemConfigCacheKey(configKey)
    const cached = await this.deps.cache.get<ISysConfigRow>(cacheKey)

    if (cached) {
      return cached
    }

    const [row] = await this.deps.db.client.select().from(sysConfig).where(and(
      eq(sysConfig.configKey, configKey),
      eq(sysConfig.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (row) {
      await this.deps.cache.set(cacheKey, row, SYS_CONFIG_CACHE_TTL_SECONDS)
    }

    return row
  }

  /** 读取参数值，参数缺失或已删除时返回 undefined */
  async getValue(configKey: string) {
    return (await this.getRow(configKey))?.configValue
  }
}
