import type { Middleware } from 'nitro/h3'
import type { ContextCurrentUser } from '~server/interfaces/cls-store.interface'
import { createExpressContext, XltMode } from '@xlt-token/core'
import { and, eq } from 'drizzle-orm'
import { uniqBy } from 'es-toolkit'
import { HTTPError, setResponseHeader } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { getXltInstance } from '~server/compat/auth'
import { db } from '~server/compat/db'
import { ErrorEnum } from '~server/enums'
import { YesOrNoEnum } from '~shared/enums'
import { requireCurrentUser, runWithRequestContext, setCurrentUser } from './context'

/** 密码过期后仍允许访问的接口：获取身份、资料、修改密码、刷新令牌与退出 */
const PASSWORD_EXPIRED_ALLOWED_PATHS = [
  '/api/auth/logout',
  '/api/auth/refresh',
  '/api/current-user/info',
  '/api/current-user/profile',
  '/api/current-user/update-password',
]

const DEFAULT_PASSWORD_EXPIRE_DAYS = 0
const DAY_MS = 24 * 60 * 60 * 1000

/** 与 PasswordPolicyService 一致：只保留有效期判断所需的最小查询 */
async function isPasswordExpired(user: { passwordUpdatedAt: Date | null, createdAt: Date }): Promise<boolean> {
  const [row] = await db
    .select({ configValue: sysConfig.configValue })
    .from(sysConfig)
    .where(and(
      eq(sysConfig.configKey, 'sys.password.expireDays'),
      eq(sysConfig.isDelete, YesOrNoEnum.NO),
    ))
    .limit(1)

  const parsed = Number(row?.configValue)
  const expireDays = Number.isInteger(parsed) && parsed >= 0
    ? parsed
    : DEFAULT_PASSWORD_EXPIRE_DAYS

  if (expireDays <= 0) {
    return false
  }

  const updatedAt = user.passwordUpdatedAt ?? user.createdAt
  return Date.now() - new Date(updatedAt).getTime() > expireDays * DAY_MS
}

/** 复刻 ContextService.setCurrentUser 的快照构造 */
async function loadCurrentUserSnapshot(loginId: string): Promise<ContextCurrentUser> {
  const user = await db.query.sysUser.findFirst({
    where: {
      id: loginId,
    },
    columns: {
      password: false,
    },
    with: {
      depts: true,
      roles: {
        with: {
          menus: true,
          depts: true,
        },
      },
    },
  })

  if (!user) {
    throw new HTTPError({
      status: 401,
      message: ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR),
    })
  }

  const { roles, depts, ...rest } = user
  const roleList = [...roles]

  return {
    id: rest.id,
    userName: rest.userName,
    permissions: uniqBy(roleList.flatMap(role => [...role.menus]), menu => menu.id).map(menu => menu.menuKey),
    roles: roleList.map(role => role.roleKey),
    passwordExpired: await isPasswordExpired(user),
    deptIds: [...depts].map(dept => dept.id),
    dataScopes: roleList.map(role => ({
      scope: role.dataScope,
      deptIds: [...role.depts].map(dept => dept.id),
    })),
  }
}

function assertPasswordNotExpired(pathname: string, user: ContextCurrentUser): void {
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

/**
 * 登录校验：header-only Bearer token → 加载用户快照写入 ALS → 校验密码有效期。
 * 绞杀期按路由显式挂载，避免把鉴权施加到仍由 Nest 处理的路径。
 */
export function requireLogin(): Middleware {
  return async (event, next) => runWithRequestContext(event, async () => {
    const headers = Object.fromEntries(event.req.headers.entries())
    const httpContext = createExpressContext(
      {
        headers,
        query: Object.fromEntries(event.url.searchParams),
        _xltState: {},
      },
      {
        setHeader(name, value) {
          setResponseHeader(event, name, value)
        },
        // 未使用 cookie
        cookie() {},
      },
    )

    // xlt 抛出的 NotLoginException 不是 HTTPError，h3 会在进入统一错误出口前打印整块堆栈；转成 HTTPError 保持静默
    const loginResult = await getXltInstance().stpLogic.checkLogin(httpContext).catch((err: unknown) => {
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

    const user = await loadCurrentUserSnapshot(loginResult.loginId)
    setCurrentUser(user)
    assertPasswordNotExpired(event.url.pathname, user)

    return next()
  })
}

/**
 * 权限校验：从 ALS 快照比对权限码，默认全部满足（与 @RequirePermission 语义一致）。
 * 不依赖路由元数据，直接声明在 handler 的 middleware 数组中。
 */
export function permission(...permissions: string[]): Middleware {
  return async (_event, next) => {
    const { stpPermLogic } = getXltInstance()
    await stpPermLogic.checkPermission(requireCurrentUser().id, permissions, XltMode.AND).catch((err: unknown) => {
      throw new HTTPError({
        status: 403,
        message: err instanceof Error
          ? err.message
          : '无权限访问',
      })
    })
    return next()
  }
}
