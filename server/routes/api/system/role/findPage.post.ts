import type { SQL } from 'drizzle-orm'
import { and, count, eq, gte, like, lte, sql } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysRole } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findSystemRolePageReqSchema, findSystemRolePageResSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 分页查询角色（含自定义数据范围部门），支持名称/标识/可用状态与创建时间过滤 */
export default defineValidatedHandler({
  validate: {
    body: findSystemRolePageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_ROLE_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRoleController_findPage',
      tags: ['SystemRole'],
      summary: '查询系统角色分页列表',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findSystemRolePageResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()

    // 条件只构造一次，列表与 count 共用；关系查询会别名表，条件按传入的表构造
    const buildCondition = (table: typeof sysRole): SQL => and(
      rest.roleName
        ? like(table.roleName, `%${rest.roleName}%`)
        : undefined,
      rest.roleKey
        ? like(table.roleKey, `%${rest.roleKey}%`)
        : undefined,
      rest.isAvailable
        ? eq(table.isAvailable, rest.isAvailable)
        : undefined,
      rest.beginTime
        ? and(gte(table.createdAt, new Date(rest.beginTime)), rest.endTime
            ? lte(table.createdAt, new Date(rest.endTime))
            : undefined)
        : undefined,
      eq(table.isDelete, YesOrNoEnum.NO),
    ) ?? sql`true`

    const [data, [totalRow]] = await Promise.all([
      db.query.sysRole.findMany({
        where: { RAW: buildCondition },
        with: { depts: true },
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
      db
        .select({
          value: count(),
        })
        .from(sysRole)
        .where(buildCondition(sysRole)),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  },
})
