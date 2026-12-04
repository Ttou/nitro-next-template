import { defineValidatedHandler } from 'nitro/h3'
import { exportSystemUserExcel } from '~server/lib/excel-definitions/user.excel'
import { exportExcel } from '~server/runtime/excel'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { findUsersPage } from '~server/runtime/user-query'
import { findSystemUserPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按筛选条件导出当前页用户（与列表查询使用同一分页参数） */
export default defineValidatedHandler({
  validate: {
    body: findSystemUserPageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_USER_EXPORT),
    operLog({
      title: '用户管理',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'SystemUserController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemUserController_export',
      tags: ['SystemUser'],
      summary: '导出系统用户',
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
    const { data } = await findUsersPage(await event.req.json())

    return await exportExcel(event, exportSystemUserExcel(), data)
  },
})
