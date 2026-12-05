import { count } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysRole } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { buildRoleCondition } from '~server/modules/system/system-list-filters'
import { findSystemRolePageReqSchema, findSystemRolePageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询角色（含自定义数据范围部门），支持名称/标识/可用状态与创建时间过滤 */
export default defineValidatedHandler({
  validate: {
    body: findSystemRolePageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_ROLE_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRole_findPage',
      tags: ['SystemRole'],
      summary: '查询系统角色分页列表',
      responses: openAPIResponses(findSystemRolePageResSchema()),
    },
  },
  async handler(event) {
    const { page, pageSize, ...remainingFields } = await event.req.json()

    // 关系查询会别名表，条件按传入的表构造
    const buildCondition = buildRoleCondition(remainingFields)

    const [data, [totalRow]] = await Promise.all([
      resolve(Database).client.query.sysRole.findMany({
        where: { RAW: buildCondition },
        with: { depts: true },
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
      resolve(Database).client.select({
        value: count(),
      }).from(sysRole).where(buildCondition(sysRole)),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  },
})
