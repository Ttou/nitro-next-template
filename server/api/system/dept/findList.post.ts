import { and, eq, like } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { z } from 'zod'
import { sysDept } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { openAPIResponses } from '~server/lib/openapi'
import { findSystemDeptListReqSchema, sysDeptEntityExcludeRelationSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 条件查询部门列表（含禁用项） */
export default defineValidatedHandler({
  validate: {
    body: findSystemDeptListReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DEPT_FIND_LIST),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDept_findList',
      tags: ['SystemDept'],
      summary: '查询部门列表',
      responses: openAPIResponses(z.array(sysDeptEntityExcludeRelationSchema())),
    },
  },
  async handler(event) {
    const { deptName, deptKey, isAvailable } = await event.req.json()

    return await resolve(Database).client.select().from(sysDept).where(and(
      deptName
        ? like(sysDept.deptName, `%${deptName}%`)
        : undefined,
      deptKey
        ? like(sysDept.deptKey, `%${deptKey}%`)
        : undefined,
      isAvailable
        ? eq(sysDept.isAvailable, isAvailable)
        : undefined,
      eq(sysDept.isDelete, YesOrNoEnum.NO),
    ))
  },
})
