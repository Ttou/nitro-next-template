import { defineValidatedHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { UserQueryService } from '~server/container/modules/auth/user-query'
import { openAPIResponses } from '~server/lib/openapi'
import { exportSystemUserExcel } from '~server/modules/excel/definitions/user.excel'
import { exportExcel } from '~server/modules/excel/io'
import { operLog } from '~server/modules/log/oper-log'
import { findSystemUserPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按筛选条件导出当前页用户（与列表查询使用同一分页参数） */
export default defineValidatedHandler({
  validate: {
    body: findSystemUserPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_USER_EXPORT),
    operLog({
      title: '用户管理',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'SystemUserController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemUser_export',
      tags: ['SystemUser'],
      summary: '导出系统用户',
      responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    },
  },
  async handler(event) {
    const { data } = await resolve(UserQueryService).findPage(await event.req.json())

    return await exportExcel(event, exportSystemUserExcel(), data)
  },
})
