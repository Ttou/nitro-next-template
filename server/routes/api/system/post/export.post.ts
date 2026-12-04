import { and, eq, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysPost } from '~db/schema'
import { db } from '~server/compat/db'
import { exportSystemPostExcel } from '~server/lib/excel-definitions/post.excel'
import { exportExcel } from '~server/runtime/excel'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { findSystemPostPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按筛选条件导出当前页岗位（与列表查询使用同一分页参数） */
export default defineValidatedHandler({
  validate: {
    body: findSystemPostPageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_POST_EXPORT),
    operLog({
      title: '岗位管理',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'SystemPostController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPostController_export',
      tags: ['SystemPost'],
      summary: '导出岗位',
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
      rest.postName
        ? like(sysPost.postName, `%${rest.postName}%`)
        : undefined,
      rest.postKey
        ? like(sysPost.postKey, `%${rest.postKey}%`)
        : undefined,
      rest.isAvailable
        ? eq(sysPost.isAvailable, rest.isAvailable)
        : undefined,
      rest.beginTime
        ? and(gte(sysPost.createdAt, new Date(rest.beginTime)), rest.endTime
            ? lte(sysPost.createdAt, new Date(rest.endTime))
            : undefined)
        : undefined,
      eq(sysPost.isDelete, YesOrNoEnum.NO),
    )

    const data = await db
      .select()
      .from(sysPost)
      .where(where)
      .limit(pageSize)
      .offset((page - 1) * pageSize)

    return await exportExcel(event, exportSystemPostExcel(), data)
  },
})
