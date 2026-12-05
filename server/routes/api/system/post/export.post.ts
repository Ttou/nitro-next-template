import { defineValidatedHandler } from 'nitro/h3'
import { sysPost } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { exportSystemPostExcel } from '~server/container/modules/excel/definitions/post.excel'
import { ExcelService } from '~server/container/modules/excel/io'

import { OperLogService } from '~server/container/modules/log/oper-log'
import { buildPostCondition } from '~server/container/modules/system/list-query'
import { openAPIResponses } from '~server/lib/openapi'
import { findSystemPostPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按筛选条件导出当前页岗位（与列表查询使用同一分页参数） */
export default defineValidatedHandler({
  validate: {
    body: findSystemPostPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_POST_EXPORT),
    OperLogService.operLog({
      title: '岗位管理',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'SystemPostController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPost_export',
      tags: ['SystemPost'],
      summary: '导出岗位',
      responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()
    const where = buildPostCondition(rest)

    const data = await resolve(Database).client.select().from(sysPost).where(where).limit(pageSize).offset((page - 1) * pageSize)

    return await resolve(ExcelService).export(event, exportSystemPostExcel(), data)
  },
})
