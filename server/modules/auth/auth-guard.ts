import type { H3Event, Middleware } from 'nitro/h3'
import type { XltAuth } from '~server/core/xlt'
import type { IContextCurrentUser, RequestContext } from './request-context'
import type { UserSnapshotService } from './user-snapshot'
import { XltMode } from '@xlt-token/core'
import { HTTPError } from 'nitro/h3'
import { Component } from '~server/container/component'
import { resolve } from '~server/container/registry'
import { ErrorEnum } from '~server/core/constants/enums'
import { createXltHttpContext } from '~server/lib/xlt/http-context'

/** 密码过期后仍允许访问的接口：获取身份、资料、修改密码、刷新令牌与退出 */
const PASSWORD_EXPIRED_ALLOWED_PATHS = [
  '/api/auth/logout',
  '/api/auth/refresh',
  '/api/current-user/info',
  '/api/current-user/profile',
  '/api/current-user/update-password',
]

/**
 * 登录与权限校验。
 *
 * `requireLogin` / `permission` 是静态工厂：路由与中间件模块在启动期就会被加载，
 * 早于容器初始化，因此这两个工厂只返回闭包，把 `resolve(AuthGuard)` 推迟到请求期。
 */
export class AuthGuard extends Component<{
  xlt: XltAuth
  userSnapshot: UserSnapshotService
  requestContext: RequestContext
}> {
  static override readonly key = 'authGuard'
  static override readonly order = 150

  /**
   * 登录校验中间件：header-only Bearer token → 加载用户快照写入 ALS → 校验密码有效期。
   * 由全局中间件 `30-auth.ts` 默认挂载，公开接口在白名单中放行。
   */
  static requireLogin(): Middleware {
    return (event, next) => resolve(AuthGuard).login(event, next)
  }

  /**
   * 权限校验中间件：从 ALS 快照比对权限码，默认全部满足（与 @RequirePermission 语义一致）。
   * 不依赖路由元数据，直接声明在 handler 的 middleware 数组中。
   */
  static permission(...permissions: string[]): Middleware {
    return async (_event, next) => {
      await resolve(AuthGuard).assertPermission(permissions)
      return next()
    }
  }

  async login(event: H3Event, next: () => unknown): Promise<unknown> {
    return this.deps.requestContext.run(event, async () => {
      const httpContext = createXltHttpContext(event)

      // xlt 抛出的 NotLoginException 不是 HTTPError，h3 会在进入统一错误出口前打印整块堆栈；转成 HTTPError 保持静默
      const loginResult = await this.deps.xlt.instance.stpLogic.checkLogin(httpContext).catch((err: unknown) => {
        throw new HTTPError({
          status: 401,
          message: err instanceof Error
            ? err.message
            : ErrorEnum.label(ErrorEnum.TOKEN_INVALID_ERROR),
        })
      })

      if (!loginResult.loginId) {
        throw new HTTPError({
          status: 401,
          message: ErrorEnum.label(ErrorEnum.TOKEN_INVALID_ERROR),
        })
      }

      const user = await this.deps.userSnapshot.loadUser(loginResult.loginId)
      this.deps.requestContext.setCurrentUser(user)
      this.#assertPasswordNotExpired(event.url.pathname, user)

      return next()
    })
  }

  async assertPermission(permissions: string[]): Promise<void> {
    const { stpPermLogic } = this.deps.xlt.instance

    await stpPermLogic
      .checkPermission(this.deps.requestContext.requireCurrentUser().id, permissions, XltMode.AND)
      .catch((err: unknown) => {
        throw new HTTPError({
          status: 403,
          message: err instanceof Error
            ? err.message
            : '无权限访问',
        })
      })
  }

  #assertPasswordNotExpired(pathname: string, user: IContextCurrentUser): void {
    if (!user.passwordExpired) {
      return
    }

    if (PASSWORD_EXPIRED_ALLOWED_PATHS.some(allowed => pathname === allowed || pathname.startsWith(`${allowed}/`))) {
      return
    }

    throw new HTTPError({
      status: 403,
      message: ErrorEnum.label(ErrorEnum.PASSWORD_EXPIRED_ERROR),
    })
  }
}
