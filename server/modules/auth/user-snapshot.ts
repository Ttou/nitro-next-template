import type { Database } from '~server/core/database'
import type { PasswordPolicyService } from './password-policy'
import type { IContextCurrentUser } from './request-context'
import { uniqBy } from 'es-toolkit'
import { HTTPError } from 'nitro/h3'
import { Component } from '~server/container/component'
import { ErrorEnum } from '~server/core/constants/enums'
import { YesOrNoEnum } from '~shared/enums'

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

interface ISnapshotEntry {
  value: IContextCurrentUser
  expiresAt: number
}

/** 鉴权快照加载与进程内缓存 */
export class UserSnapshotService extends Component<{ db: Database, passwordPolicy: PasswordPolicyService }> {
  static override readonly key = 'userSnapshot'
  static override readonly order = 120

  #cache = new Map<string, ISnapshotEntry>()

  /** 主动失效单个用户的快照：改密、停用、删除、调整角色后调用 */
  invalidate(userId: string): void {
    this.#cache.delete(userId)
  }

  /** 清空全部快照：角色/菜单/部门等会影响多人的变更后调用 */
  clear(): void {
    this.#cache.clear()
  }

  /** 复刻 ContextService.setCurrentUser 的快照构造，只取鉴权需要的列；仅未删除且可用的用户能取到快照 */
  async loadUser(loginId: string): Promise<IContextCurrentUser> {
    const cached = this.#readCached(loginId)

    if (cached) {
      return cached
    }

    const user = await this.deps.db.client.query.sysUser.findFirst({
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

    const { roles, depts, ...remainingFields } = user
    const roleList = [...roles]

    const snapshot: IContextCurrentUser = {
      id: remainingFields.id,
      userName: remainingFields.userName,
      permissions: uniqBy(roleList.flatMap(role => [...role.menus]), menu => menu.menuKey).map(menu => menu.menuKey),
      roles: roleList.map(role => role.roleKey),
      passwordExpired: await this.deps.passwordPolicy.isExpired(user),
      deptIds: [...depts].map(dept => dept.id),
      dataScopes: roleList.map(role => ({
        scope: role.dataScope,
        deptIds: [...role.depts].map(dept => dept.id),
      })),
    }

    this.#writeCached(loginId, snapshot)

    return snapshot
  }

  #readCached(loginId: string): IContextCurrentUser | undefined {
    const entry = this.#cache.get(loginId)

    if (!entry) {
      return undefined
    }

    if (entry.expiresAt <= Date.now()) {
      this.#cache.delete(loginId)
      return undefined
    }

    return entry.value
  }

  #writeCached(loginId: string, value: IContextCurrentUser): void {
    if (this.#cache.size >= USER_SNAPSHOT_MAX_ENTRIES && !this.#cache.has(loginId)) {
      const oldest = this.#cache.keys().next().value

      if (oldest !== undefined) {
        this.#cache.delete(oldest)
      }
    }

    this.#cache.set(loginId, {
      value,
      expiresAt: Date.now() + USER_SNAPSHOT_TTL_MS,
    })
  }
}
