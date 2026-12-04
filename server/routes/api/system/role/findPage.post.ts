import { and, count, eq, gte, like, lte } from 'drizzle-orm'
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

    const [data, [totalRow]] = await Promise.all([
      db.query.sysRole.findMany({
        where: {
          AND: [
            rest.roleName
              ? {
                  roleName: { like: `%${rest.roleName}%` },
                }
              : {},
            rest.roleKey
              ? {
                  roleKey: { like: `%${rest.roleKey}%` },
                }
              : {},
            rest.isAvailable
              ? {
                  isAvailable: { eq: rest.isAvailable },
                }
              : {},
            rest.beginTime
              ? {
                  createdAt: {
                    gte: new Date(rest.beginTime),
                    ...(rest.endTime
                      ? {
                          lte: new Date(rest.endTime),
                        }
                      : {}),
                  },
                }
              : {},
            { isDelete: YesOrNoEnum.NO },
          ],
        },
        with: { depts: true },
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
      db
        .select({
          value: count(),
        })
        .from(sysRole)
        .where(and(
          rest.roleName
            ? like(sysRole.roleName, `%${rest.roleName}%`)
            : undefined,
          rest.roleKey
            ? like(sysRole.roleKey, `%${rest.roleKey}%`)
            : undefined,
          rest.isAvailable
            ? eq(sysRole.isAvailable, rest.isAvailable)
            : undefined,
          rest.beginTime
            ? and(gte(sysRole.createdAt, new Date(rest.beginTime)), rest.endTime
                ? lte(sysRole.createdAt, new Date(rest.endTime))
                : undefined)
            : undefined,
          eq(sysRole.isDelete, YesOrNoEnum.NO),
        )),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  },
})
