import { and, count, eq, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { db } from '~server/infra/db'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { openAPIResponses } from '~server/openapi/schema'
import { findSystemConfigPageReqSchema, findSystemConfigPageResSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 分页查询配置，支持名称/标识/内置标记与创建时间过滤 */
export default defineValidatedHandler({
  validate: {
    body: findSystemConfigPageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_CONFIG_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemConfig_findPage',
      tags: ['SystemConfig'],
      summary: '查询系统配置分页列表',
      responses: openAPIResponses(findSystemConfigPageResSchema()),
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

    const [data, [totalRow]] = await Promise.all([
      db
        .select()
        .from(sysConfig)
        .where(where)
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({
          value: count(),
        })
        .from(sysConfig)
        .where(where),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  },
})
