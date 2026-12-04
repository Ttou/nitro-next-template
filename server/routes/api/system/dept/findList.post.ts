import { and, eq, like } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { z } from 'zod'
import { sysDept } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findSystemDeptListReqSchema, sysDeptEntityExcludeRelationSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 条件查询部门列表（含禁用项） */
export default defineValidatedHandler({
  validate: {
    body: findSystemDeptListReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DEPT_FIND_LIST),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDeptController_findList',
      tags: ['SystemDept'],
      summary: '查询部门列表',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(z.array(sysDeptEntityExcludeRelationSchema())),
        },
      },
    },
  },
  async handler(event) {
    const { deptName, deptKey, isAvailable } = await event.req.json()

    return await db
      .select()
      .from(sysDept)
      .where(and(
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
