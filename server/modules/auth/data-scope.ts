import type { SQL } from 'drizzle-orm'
import type { Database } from '~server/core/database'
import type { RequestContext } from './request-context'
import { and, eq, inArray, or } from 'drizzle-orm'
import { HTTPError } from 'nitro/h3'
import { relUserDept, relUserRole, sysDept, sysUser } from '~db/schema'
import { Component } from '~server/container/component'
import { ErrorEnum } from '~server/core/constants/enums'
import { DataScopeEnum, YesOrNoEnum } from '~shared/enums'

/** 用户表：关系查询会把表别名成 d0，条件必须基于传入的别名表构造 */
export type IUserTable = typeof sysUser

/** 部门父子关系缓存有效期：部门结构变更极少，30 秒足以摊平高并发下的重复全表查询 */
const DEPT_TREE_TTL_MS = 30 * 1000

/** 部门父子关系：部门 id -> 直接子部门 id 列表 */
type IDeptChildrenMap = Map<string, string[]>

/** 当前用户的数据权限范围 */
export class DataScopeService extends Component<{ db: Database, requestContext: RequestContext }> {
  static override readonly key = 'dataScope'
  static override readonly order = 160

  /** 部门树缓存，带过期时间；仅本进程有效，多实例各自缓存 */
  #deptChildren: { map: IDeptChildrenMap, expiresAt: number } | undefined

  /** 部门增删改后主动失效缓存，避免 30 秒窗口内继续按旧结构算可见范围 */
  invalidateDeptTree(): void {
    this.#deptChildren = undefined
  }

  /** 读取部门父子关系，命中缓存则直接返回，否则全表查询一次并写入缓存 */
  async #getDeptChildren(): Promise<IDeptChildrenMap> {
    const cached = this.#deptChildren

    if (cached && cached.expiresAt > Date.now()) {
      return cached.map
    }

    const allDepts = await this.deps.db.client
      .select({
        id: sysDept.id,
        parentId: sysDept.parentId,
      })
      .from(sysDept)
      .where(eq(sysDept.isDelete, YesOrNoEnum.NO))
    const childrenMap: IDeptChildrenMap = new Map()

    for (const dept of allDepts) {
      if (dept.parentId) {
        childrenMap.set(dept.parentId, [
          ...childrenMap.get(dept.parentId) ?? [],
          dept.id,
        ])
      }
    }

    this.#deptChildren = { map: childrenMap, expiresAt: Date.now() + DEPT_TREE_TTL_MS }

    return childrenMap
  }

  /**
   * 当前用户的数据范围过滤条件
   *
   * 返回「按表生成条件」的函数而不是现成 SQL：关系查询里的表会被别名成 `d0`，
   * 直接用 `sysUser.id` 会拼出 `sys_user.id` 这种不存在的列名。
   * 把「算一次可见部门」与「生成条件」拆开后，列表与 count 共用同一次范围计算。
   *
   * 任一角色为「全部数据」时返回 null 表示不受限；
   * 否则取并集：本人、自定义部门、本部门、本部门及以下。
   */
  async buildUserFilter(): Promise<(table: IUserTable) => SQL | null> {
    const user = this.deps.requestContext.requireCurrentUser()

    if (user.dataScopes.some(item => item.scope === DataScopeEnum.ALL)) {
      return () => null
    }

    const deptIds = new Set<string>()
    let needChildrenDepts = false

    for (const item of user.dataScopes) {
      if (item.scope === DataScopeEnum.CUSTOM) {
        item.deptIds.forEach(id => deptIds.add(id))
      }
      else if (item.scope === DataScopeEnum.DEPT) {
        user.deptIds.forEach(id => deptIds.add(id))
      }
      else if (item.scope === DataScopeEnum.DEPT_AND_CHILD) {
        needChildrenDepts = true
      }
    }

    if (needChildrenDepts && user.deptIds.length > 0) {
      const childrenMap = await this.#getDeptChildren()

      const queue = [...user.deptIds]
      while (queue.length > 0) {
        const parentId = queue.pop()!
        deptIds.add(parentId)
        for (const childId of childrenMap.get(parentId) ?? []) {
          if (!deptIds.has(childId)) {
            queue.push(childId)
          }
        }
      }
    }

    const deptUserIds = deptIds.size > 0
      ? this.deps.db.client
          .select({ userId: relUserDept.userId })
          .from(relUserDept)
          .where(inArray(relUserDept.deptId, [...deptIds]))
      : undefined

    return table => or(
      eq(table.id, user.id),
      deptUserIds
        ? inArray(table.id, deptUserIds)
        : undefined,
    ) ?? null
  }

  /** 当前用户是否不受数据范围限制（任一角色为「全部数据」） */
  isUnrestricted(): boolean {
    return this.deps.requestContext.requireCurrentUser().dataScopes.some(item => item.scope === DataScopeEnum.ALL)
  }

  /**
   * 写操作的目标用户必须落在当前用户的数据范围内。
   *
   * 列表查询已按范围过滤，但更新 / 删除 / 重置密码只按 id 定位目标；不补这一步，
   * 受限角色（如部门管理员）就能操作范围外的账号，并通过重设角色给自己提权。
   * 本人永远放行，避免用户无法编辑自己的资料。
   */
  async assertUserAccessible(targetUserId: string): Promise<void> {
    const user = this.deps.requestContext.requireCurrentUser()

    if (targetUserId === user.id || this.isUnrestricted()) {
      return
    }

    const filter = await this.buildUserFilter()
    const [record] = await this.deps.db.client
      .select({ id: sysUser.id })
      .from(sysUser)
      .where(and(
        eq(sysUser.id, targetUserId),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
        filter(sysUser) ?? undefined,
      ))
      .limit(1)

    if (!record) {
      throw new HTTPError({
        status: 403,
        message: ErrorEnum.label(ErrorEnum.FORBIDDEN_ERROR),
      })
    }
  }

  /**
   * 角色分配不能超出操作者自身持有范围。
   *
   * 只有「全部数据」的角色可以任意分配；其余角色只能分配自己已拥有的角色，
   * 否则拥有用户编辑权限的普通管理员可以给自己或他人授予管理员角色。
   */
  async assertRolesGrantable(roleIds: string[]): Promise<void> {
    if (roleIds.length === 0 || this.isUnrestricted()) {
      return
    }

    const user = this.deps.requestContext.requireCurrentUser()
    const owned = await this.deps.db.client
      .select({ roleId: relUserRole.roleId })
      .from(relUserRole)
      .where(eq(relUserRole.userId, user.id))
    const ownedIds = new Set(owned.map(item => item.roleId))
    const illegal = roleIds.filter(roleId => !ownedIds.has(roleId))

    if (illegal.length > 0) {
      throw new HTTPError({
        status: 403,
        message: '只能分配自己已拥有的角色',
      })
    }
  }
}
