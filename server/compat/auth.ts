import type { StpInterface, XltInstance } from '@xlt-token/core'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createXltInstance } from '@xlt-token/core'
import { createJwtStrategyConfig, JwtStrategy } from '@xlt-token/jwt'
import { IORedisStore } from '@xlt-token/store-redis'
import { APP_ENV, AppEnvEnum } from '~server/enums'
import { getCurrentUser } from '~server/runtime/context'
import { redisClient } from './redis'

/** dev 读源码目录，prod 读构建产物复制出的 secrets/（相对进程工作目录） */
const keyDir = APP_ENV === AppEnvEnum.DEV
  ? 'resource/secrets'
  : 'secrets'

type JwtKeys = Parameters<typeof createJwtStrategyConfig>[0]['keys']

function readJwtKeys(): JwtKeys {
  const absPath = resolve(join(keyDir, 'jwt-keys.json'))
  try {
    return JSON.parse(readFileSync(absPath, 'utf8')) as JwtKeys
  }
  catch (err) {
    throw new Error(`读取 JWT 密钥文件失败：${absPath}，请执行 pnpm gen:secrets`, { cause: err })
  }
}

/** 权限与角色均取当前请求的 ALS 快照，不再按 loginId 回查数据库 */
const stpInterface: StpInterface = {
  async getPermissionList() {
    return getCurrentUser()?.permissions ?? []
  },
  async getRoleList() {
    return getCurrentUser()?.roles ?? []
  },
}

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
  strategy: new JwtStrategy(createJwtStrategyConfig({
    activeKid: '2026-08',
    keys: readJwtKeys(),
    issuer: 'xlt-token',
  })),
  stpInterface,
})

export function getXltInstance(): XltInstance {
  return instance
}
