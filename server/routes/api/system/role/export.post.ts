import { and, eq, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysRole } from '~db/schema'
import { db } from '~server/compat/db'
import { exportSystemRoleExcel } from '~server/lib/excel-definitions/role.excel'
import { exportExcel } from '~server/runtime/excel'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { findSystemRolePageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按筛选条件导出当前页角色（与列表查询使用同一分页参数） */
export default defineValidatedHandler({
  validate: {
    body: findSystemRolePageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_ROLE_EXPORT),
    operLog({
      title: '角色管理',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'SystemRoleController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRoleController_export',
      tags: ['SystemRole'],
      summary: '导出系统角色',
      responses: {
        200: {
          description: '请求成功',
          content: {
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
              schema: { type: 'string', format: 'binary' },
            },
          },
        },
      },
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()
    const where = and(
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
    )

    const data = await db
      .select()
      .from(sysRole)
      .where(where)
      .limit(pageSize)
      .offset((page - 1) * pageSize)

    return await exportExcel(event, exportSystemRoleExcel(), data)
  },
})
