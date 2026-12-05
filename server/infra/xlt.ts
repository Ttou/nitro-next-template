import type { StpInterface, XltInstance } from '@xlt-token/core'
import type { Redis } from 'ioredis'
import type { InfraProvider } from '~server/lib/provider-registry'
import { createXltInstance } from '@xlt-token/core'
import { IORedisStore } from '@xlt-token/store-redis'
import { resolveInfra } from '~server/lib/provider-registry'
import { getCurrentUser } from '~server/modules/auth/context'

/** 权限与角色均取当前请求的 ALS 快照，不再按 loginId 回查数据库 */
const stpInterface: StpInterface = {
  async getPermissionList() {
    return getCurrentUser()?.permissions ?? []
  },
  async getRoleList() {
    return getCurrentUser()?.roles ?? []
  },
}

export const xltProvider: InfraProvider<XltInstance, { redis: Redis }> = {
  key: 'xlt',
  name: 'XLT',
  order: 50,
  create({ redis }) {
    /**
     * 不指定 strategy，默认使用 UuidStrategy 的不透明令牌：
     * 历史上签发的就是 UUID 令牌，沿用同一策略以保持已有令牌兼容。
     */
    return createXltInstance({
      config: {
        timeout: '7d',
        lifecycle: {
          expiration: {
            mode: 'fixed',
            ttl: '7d',
          },
          refresh: {
            enabled: true,
            ttl: '30d',
            rotate: false,
            // 多标签页同时续期时不做回放熔断，避免误伤整条令牌家族
            replayDetection: 'off',
          },
        },
      },
      store: new IORedisStore(redis),
      stpInterface,
    })
  },
}

export function getXltInstance(): XltInstance {
  return resolveInfra(xltProvider)
}
