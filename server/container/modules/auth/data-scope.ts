import type { SQL } from 'drizzle-orm'
import type { Database } from '~server/container/infra/db'
import type { RequestContext } from './request-context'
import { eq, inArray, or } from 'drizzle-orm'
import { relUserDept, sysDept, sysUser } from '~db/schema'
import { Component } from '~server/container/component'
import { DataScopeEnum, YesOrNoEnum } from '~shared/enums'

/** 用户表：关系查询会把表别名成 d0，条件必须基于传入的别名表构造 */
export type UserTable = typeof sysUser

/** 当前用户的数据权限范围 */
export class DataScopeService extends Component<{ db: Database, requestContext: RequestContext }> {
  static override readonly key = 'dataScope'
  static override readonly order = 160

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
  async getFilter(): Promise<(table: UserTable) => SQL | null> {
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
      const allDepts = await this.deps.db.client
        .select({
          id: sysDept.id,
          parentId: sysDept.parentId,
        })
        .from(sysDept)
        .where(eq(sysDept.isDelete, YesOrNoEnum.NO))
      const childrenMap = new Map<string, string[]>()

      for (const dept of allDepts) {
        if (dept.parentId) {
          childrenMap.set(dept.parentId, [
            ...childrenMap.get(dept.parentId) ?? [],
            dept.id,
          ])
        }
      }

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
}
