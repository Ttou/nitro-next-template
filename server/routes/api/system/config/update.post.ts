import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { CONFIG_VALUE_MASK, SENSITIVE_CONFIG_KEYS } from '~server/constants/config.constant'
import { ErrorEnum, systemConfigCacheKey } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { CacheService } from '~server/container/modules/system/cache'
import { openAPIResponses } from '~server/lib/openapi'
import { updateSystemConfigReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按 id + configKey 定位记录后局部更新，并清除该键的缓存 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemConfigReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_CONFIG_UPDATE),
    OperLogService.operLog({
      title: '配置管理',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'SystemConfigController_update',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemConfig_update',
      tags: ['SystemConfig'],
      summary: '更新系统配置',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, configKey, ...rest } = await event.req.json()
    const [oldRecord] = await resolve(Database).client.select({ id: sysConfig.id }).from(sysConfig).where(and(
      eq(sysConfig.id, id),
      eq(sysConfig.configKey, configKey),
      eq(sysConfig.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.CONFIG_NOT_FOUND_ERROR),
      })
    }

    // 敏感键在列表里是掩码：表单原样提交时保留库中现值，避免把掩码写进配置
    const { configValue, ...others } = rest
    const values = SENSITIVE_CONFIG_KEYS.has(configKey) && configValue === CONFIG_VALUE_MASK
      ? others
      : rest

    await resolve(Database).client.update(sysConfig).set({
      ...values,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(eq(sysConfig.id, id))

    await resolve(CacheService).delete([
      systemConfigCacheKey(configKey),
    ])
  },
})
