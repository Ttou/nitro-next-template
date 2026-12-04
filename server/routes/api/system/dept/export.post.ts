import { and, eq, like } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysDept } from '~db/schema'
import { db } from '~server/compat/db'
import { exportSystemDeptExcel } from '~server/lib/excel-definitions/dept.excel'
import { exportExcel } from '~server/runtime/excel'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { findSystemDeptListReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 导出部门：额外把 parentId 还原为上级部门标识 parentKey */
export default defineValidatedHandler({
  validate: {
    body: findSystemDeptListReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DEPT_EXPORT),
    operLog({
      title: '部门管理',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'SystemDeptController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDeptController_export',
      tags: ['SystemDept'],
      summary: '导出部门',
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
    const { deptName, deptKey, isAvailable } = await event.req.json()
    const where = and(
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
    )

    const [records, all] = await Promise.all([
      db
        .select()
        .from(sysDept)
        .where(where),
      db
        .select({ id: sysDept.id, deptKey: sysDept.deptKey })
        .from(sysDept),
    ])
    const keyMap = new Map(all.map(item => [item.id, item.deptKey]))
    const data = records.map(item => ({
      ...item,
      parentKey: item.parentId
        ? keyMap.get(item.parentId) ?? ''
        : '',
    }))

    return await exportExcel(event, exportSystemDeptExcel(), data)
  },
})
