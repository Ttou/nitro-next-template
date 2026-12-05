import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { resolve } from '~server/container'
import { CacheService } from '~server/core/cache'
import { CONFIG_VALUE_MASK, SENSITIVE_CONFIG_KEYS } from '~server/core/constants/config.constant'
import { ErrorEnum, systemConfigCacheKey } from '~server/core/constants/enums'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { RequestContext } from '~server/modules/auth/request-context'
import { OperLogService } from '~server/modules/log/oper-log'
import { updateSystemConfigReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按 id + configKey 定位记录后局部更新，并清除该键的缓存 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemConfigReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_CONFIG_UPDATE),
    OperLogService.withOperLog({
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
    const { id, configKey, ...remainingFields } = await event.req.json()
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
    const { configValue, ...others } = remainingFields
    const values = SENSITIVE_CONFIG_KEYS.has(configKey) && configValue === CONFIG_VALUE_MASK
      ? others
      : remainingFields

    await resolve(Database).client.update(sysConfig).set({
      ...values,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(eq(sysConfig.id, id))

    await resolve(CacheService).delete([
      systemConfigCacheKey(configKey),
    ])
  },
})
