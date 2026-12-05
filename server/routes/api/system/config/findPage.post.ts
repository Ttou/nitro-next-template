import { count, desc } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { maskConfigValue } from '~server/constants/config.constant'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { buildConfigCondition } from '~server/container/modules/system/list-query'
import { openAPIResponses } from '~server/lib/openapi'
import { findSystemConfigPageReqSchema, findSystemConfigPageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询配置，支持名称/标识/内置标记与创建时间过滤 */
export default defineValidatedHandler({
  validate: {
    body: findSystemConfigPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_CONFIG_FIND_PAGE),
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
    const where = buildConfigCondition(rest)

    const [data, [totalRow]] = await Promise.all([
      resolve(Database).client.select().from(sysConfig).where(where).orderBy(desc(sysConfig.createdAt)).limit(pageSize).offset((page - 1) * pageSize),
      resolve(Database).client.select({
        value: count(),
      }).from(sysConfig).where(where),
    ])

    return {
      page,
      pageSize,
      // 敏感键（如初始密码）只给掩码，避免明文出现在列表响应里
      data: data.map(maskConfigValue),
      total: totalRow?.value ?? 0,
    }
  },
})
