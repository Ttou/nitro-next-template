import { and, asc, eq, like } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { z } from 'zod'
import { sysRole } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { findSystemRoleListReqSchema, sysRoleEntityExcludeRelationSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 查询角色全量列表（含禁用项），供下拉选择使用 */
export default defineValidatedHandler({
  validate: {
    body: findSystemRoleListReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_ROLE_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRole_findList',
      tags: ['SystemRole'],
      summary: '查询角色列表',
      responses: openAPIResponses(z.array(sysRoleEntityExcludeRelationSchema())),
    },
  },
  async handler(event) {
    const { roleName, roleKey, isAvailable } = await event.req.json()

    return await resolve(Database).client.select().from(sysRole).where(and(
      roleName
        ? like(sysRole.roleName, `%${roleName}%`)
        : undefined,
      roleKey
        ? like(sysRole.roleKey, `%${roleKey}%`)
        : undefined,
      isAvailable
        ? eq(sysRole.isAvailable, isAvailable)
        : undefined,
      eq(sysRole.isDelete, YesOrNoEnum.NO),
    )).orderBy(asc(sysRole.createdAt))
  },
})
