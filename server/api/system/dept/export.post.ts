import { and, eq, like } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysDept } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { openAPIResponses } from '~server/lib/openapi'
import { exportSystemDeptExcel } from '~server/modules/excel/definitions/dept.excel'
import { exportExcel } from '~server/modules/excel/io'
import { operLog } from '~server/modules/log/oper-log'
import { findSystemDeptListReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 导出部门：额外把 parentId 还原为上级部门标识 parentKey */
export default defineValidatedHandler({
  validate: {
    body: findSystemDeptListReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DEPT_EXPORT),
    operLog({
      title: '部门管理',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'SystemDeptController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDept_export',
      tags: ['SystemDept'],
      summary: '导出部门',
      responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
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
      resolve(Database).client.select().from(sysDept).where(where),
      resolve(Database).client.select({ id: sysDept.id, deptKey: sysDept.deptKey }).from(sysDept),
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
