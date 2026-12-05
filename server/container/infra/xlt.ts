import type { StpInterface, XltInstance } from '@xlt-token/core'
import type { RedisClient } from './redis'
import { createXltInstance } from '@xlt-token/core'
import { IORedisStore } from '@xlt-token/store-redis'
import { Component } from '~server/container/component'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { resolve } from '~server/container/registry'

/** xlt-token 会话与权限校验：会话存储复用 Redis 单例 */
export class XltAuth extends Component<{ redis: RedisClient }> {
  static override readonly key = 'xlt'
  static override readonly order = 50

  #instance!: XltInstance

  /**
   * 权限与角色均取当前请求的 ALS 快照，不回查数据库。
   *
   * `RequestContext`（order 100）晚于本组件初始化，因此不能在构造期注入，
   * 只能在请求期 `resolve`；放在 `asyncInit` 内组装，避免模块顶层持有依赖绑定。
   */
  #stpInterface(): StpInterface {
    return {
      async getPermissionList() {
        return resolve(RequestContext).getCurrentUser()?.permissions ?? []
      },
      async getRoleList() {
        return resolve(RequestContext).getCurrentUser()?.roles ?? []
      },
    }
  }

  override async asyncInit(): Promise<void> {
    /**
     * 不指定 strategy，默认使用 UuidStrategy 的不透明令牌：
     * 历史上签发的就是 UUID 令牌，沿用同一策略以保持已有令牌兼容。
     *
     * 访问令牌 TTL 必须与 refresh TTL 对齐：UUID 模式下 `refreshToken` 先读 `tokenKey(token)`，
     * 而该键在登录与刷新时都按访问令牌 TTL 写入（`@xlt-token/core` 2.5.0），
     * 一旦访问 TTL 短于 refresh TTL，超过访问 TTL 后刷新必然 `TOKEN_INVALID`，refresh 窗口形同虚设。
     */
    this.#instance = createXltInstance({
      config: {
        timeout: '30d',
        lifecycle: {
          expiration: {
            mode: 'fixed',
            ttl: '30d',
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
      store: new IORedisStore(this.deps.redis.client),
      stpInterface: this.#stpInterface(),
    })
  }

  get instance(): XltInstance {
    return this.#instance
  }
}
