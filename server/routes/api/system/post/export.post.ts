import { defineValidatedHandler } from 'nitro/h3'
import { sysPost } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { exportSystemPostExcel } from '~server/modules/excel/definitions/post.excel'

import { ExcelService } from '~server/modules/excel/excel-service'
import { OperLogService } from '~server/modules/log/oper-log'
import { buildPostCondition } from '~server/modules/system/system-list-filters'
import { findSystemPostPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按筛选条件导出当前页岗位（与列表查询使用同一分页参数） */
export default defineValidatedHandler({
  validate: {
    body: findSystemPostPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_POST_EXPORT),
    OperLogService.withOperLog({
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
    const { page, pageSize, ...remainingFields } = await event.req.json()
    const where = buildPostCondition(remainingFields)

    const data = await resolve(Database).client.select().from(sysPost).where(where).limit(pageSize).offset((page - 1) * pageSize)

    return await resolve(ExcelService).exportWorkbook(event, exportSystemPostExcel(), data)
  },
})
