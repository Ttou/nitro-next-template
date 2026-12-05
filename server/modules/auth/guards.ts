import type { Middleware } from 'nitro/h3'
import type { ContextCurrentUser } from './context'
import { XltMode } from '@xlt-token/core'
import { uniqBy } from 'es-toolkit'
import { HTTPError } from 'nitro/h3'
import { ErrorEnum } from '~server/constants/enums'
import { getDb } from '~server/container/infra/db'
import { getXltInstance } from '~server/container/infra/xlt'
import { YesOrNoEnum } from '~shared/enums'
import { requireCurrentUser, runWithRequestContext, setCurrentUser } from './context'
import { createXltHttpContext } from './http-context'
import { isPasswordExpired } from './password-policy'

/** 密码过期后仍允许访问的接口：获取身份、资料、修改密码、刷新令牌与退出 */
const PASSWORD_EXPIRED_ALLOWED_PATHS = [
  '/api/auth/logout',
  '/api/auth/refresh',
  '/api/current-user/info',
  '/api/current-user/profile',
  '/api/current-user/update-password',
]

/**
 * 用户快照缓存
 *
 * 快照包含角色、权限与数据范围，每个鉴权请求都要用；不缓存时单次请求要打
 * 用户、部门、角色、角色菜单、角色部门共 5 条 SQL，后台一屏多个接口就会成倍放大。
 * 这里按 loginId 做进程内缓存，有效期短到足以让权限变更自然生效，
 * 密码变更、用户停用/删除、调整角色等路径会主动失效，避免出现「改完密码仍提示过期」；
 * 角色/菜单/部门这类影响多人的变更只靠 TTL 自然过期，不再逐个用户清缓存。
 * 缓存值是只读快照，调用方不得原地修改。
 */
const USER_SNAPSHOT_TTL_MS = 5_000

/** 缓存条目上限，超出后按写入顺序淘汰最早的一条，避免异常流量撑爆内存 */
const USER_SNAPSHOT_MAX_ENTRIES = 5_000

interface SnapshotEntry {
  value: ContextCurrentUser
  expiresAt: number
}

const snapshotCache = new Map<string, SnapshotEntry>()

/** 主动失效单个用户的快照：改密、停用、删除、调整角色后调用 */
export function invalidateUserSnapshot(userId: string): void {
  snapshotCache.delete(userId)
}

/** 清空全部快照：角色/菜单/部门等会影响多人的变更后调用 */
export function clearUserSnapshotCache(): void {
  snapshotCache.clear()
}

function readCachedSnapshot(loginId: string): ContextCurrentUser | undefined {
  const entry = snapshotCache.get(loginId)

  if (!entry) {
    return undefined
  }

  if (entry.expiresAt <= Date.now()) {
    snapshotCache.delete(loginId)
    return undefined
  }

  return entry.value
}

function writeCachedSnapshot(loginId: string, value: ContextCurrentUser): void {
  if (snapshotCache.size >= USER_SNAPSHOT_MAX_ENTRIES && !snapshotCache.has(loginId)) {
    const oldest = snapshotCache.keys().next().value

    if (oldest !== undefined) {
      snapshotCache.delete(oldest)
    }
  }

  snapshotCache.set(loginId, {
    value,
    expiresAt: Date.now() + USER_SNAPSHOT_TTL_MS,
  })
}

/** 复刻 ContextService.setCurrentUser 的快照构造，只取鉴权需要的列；仅未删除且可用的用户能取到快照 */
async function loadCurrentUserSnapshot(loginId: string): Promise<ContextCurrentUser> {
  const cached = readCachedSnapshot(loginId)

  if (cached) {
    return cached
  }

  const user = await getDb().query.sysUser.findFirst({
    where: {
      id: loginId,
      // 纵深防御：令牌校验只证明「令牌有效」，删除/停用必须在这里一并生效，
      // 避免踢出动作失败或缓存未及时失效时，旧令牌仍能在有效期内继续访问
      isDelete: YesOrNoEnum.NO,
      isAvailable: YesOrNoEnum.YES,
    },
    columns: {
      id: true,
      userName: true,
      createdAt: true,
      passwordUpdatedAt: true,
    },
    with: {
      depts: {
        columns: { id: true },
      },
      roles: {
        columns: {
          roleKey: true,
          dataScope: true,
        },
        with: {
          menus: {
            columns: { menuKey: true },
          },
          depts: {
            columns: { id: true },
          },
        },
      },
    },
  })

  if (!user) {
    // 查不到 = 用户不存在、已软删或已停用，一律按登录态失效处理
    throw new HTTPError({
      status: 401,
      message: ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR),
    })
  }

  const { roles, depts, ...rest } = user
  const roleList = [...roles]

  const snapshot: ContextCurrentUser = {
    id: rest.id,
    userName: rest.userName,
    permissions: uniqBy(roleList.flatMap(role => [...role.menus]), menu => menu.menuKey).map(menu => menu.menuKey),
    roles: roleList.map(role => role.roleKey),
    passwordExpired: await isPasswordExpired(user),
    deptIds: [...depts].map(dept => dept.id),
    dataScopes: roleList.map(role => ({
      scope: role.dataScope,
      deptIds: [...role.depts].map(dept => dept.id),
    })),
  }

  writeCachedSnapshot(loginId, snapshot)

  return snapshot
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
 * 由全局中间件 `30-auth.ts` 默认挂载，公开接口在白名单中放行。
 */
export function requireLogin(): Middleware {
  return async (event, next) => runWithRequestContext(event, async () => {
    const httpContext = createXltHttpContext(event)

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
