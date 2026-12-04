import { and, eq, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { db } from '~server/compat/db'
import { exportSystemConfigExcel } from '~server/lib/excel-definitions/config.excel'
import { exportExcel } from '~server/runtime/excel'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { findSystemConfigPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按筛选条件导出当前页配置（与列表查询使用同一分页参数） */
export default defineValidatedHandler({
  validate: {
    body: findSystemConfigPageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_CONFIG_EXPORT),
    operLog({
      title: '配置管理',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'SystemConfigController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemConfigController_export',
      tags: ['SystemConfig'],
      summary: '导出系统配置',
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
      rest.configName
        ? like(sysConfig.configName, `%${rest.configName}%`)
        : undefined,
      rest.configKey
        ? like(sysConfig.configKey, `%${rest.configKey}%`)
        : undefined,
      rest.isBuiltin
        ? eq(sysConfig.isBuiltin, rest.isBuiltin)
        : undefined,
      rest.beginTime
        ? and(gte(sysConfig.createdAt, new Date(rest.beginTime)), rest.endTime
            ? lte(sysConfig.createdAt, new Date(rest.endTime))
            : undefined)
        : undefined,
      eq(sysConfig.isDelete, YesOrNoEnum.NO),
    )

    const data = await db
      .select()
      .from(sysConfig)
      .where(where)
      .limit(pageSize)
      .offset((page - 1) * pageSize)

    return await exportExcel(event, exportSystemConfigExcel(), data)
  },
})
