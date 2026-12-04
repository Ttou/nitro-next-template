import type { SQL } from 'drizzle-orm'
import { eq, inArray, or } from 'drizzle-orm'
import { relUserDept, sysDept, sysUser } from '~db/schema'
import { db } from '~server/compat/db'
import { requireCurrentUser } from '~server/runtime/context'
import { DataScopeEnum, YesOrNoEnum } from '~shared/enums'

/**
 * 当前用户的数据范围过滤条件：任一角色为「全部数据」时返回 null（不受限）；
 * 否则取并集：本人、自定义部门、本部门、本部门及以下
 */
export async function getUserDataScopeFilter(): Promise<SQL | null> {
  const user = requireCurrentUser()

  if (user.dataScopes.some(item => item.scope === DataScopeEnum.ALL)) {
    return null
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
    const allDepts = await db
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
    ? db
        .select({ userId: relUserDept.userId })
        .from(relUserDept)
        .where(inArray(relUserDept.deptId, [...deptIds]))
    : undefined

  return or(
    eq(sysUser.id, user.id),
    deptUserIds
      ? inArray(sysUser.id, deptUserIds)
      : undefined,
  ) ?? null
}
