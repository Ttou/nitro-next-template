import type { StpInterface, XltInstance } from '@xlt-token/core'
import { createXltInstance } from '@xlt-token/core'
import { IORedisStore } from '@xlt-token/store-redis'
import { getCurrentUser } from '~server/runtime/context'
import { redisClient } from './redis'

/** 权限与角色均取当前请求的 ALS 快照，不再按 loginId 回查数据库 */
const stpInterface: StpInterface = {
  async getPermissionList() {
    return getCurrentUser()?.permissions ?? []
  },
  async getRoleList() {
    return getCurrentUser()?.roles ?? []
  },
}

/**
 * 与 Nest 运行时保持一致：不指定 strategy，默认使用 UuidStrategy 的不透明令牌。
 * Nest 侧实际下发的就是 UUID 令牌，双栈期间两边共用同一存储，令牌可互相识别。
 */
const instance = createXltInstance({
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
  store: new IORedisStore(redisClient),
  stpInterface,
})

export function getXltInstance(): XltInstance {
  return instance
}
