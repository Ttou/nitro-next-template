import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { ErrorEnum, systemConfigCacheKey } from '~server/constants/enums'
import { db } from '~server/infra/db'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { deleteAppCache } from '~server/modules/system/cache'
import { openAPIResponses } from '~server/openapi/schema'
import { updateSystemConfigReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按 id + configKey 定位记录后局部更新，并清除该键的缓存 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemConfigReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_CONFIG_UPDATE),
    operLog({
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
    const [oldRecord] = await db
      .select({ id: sysConfig.id })
      .from(sysConfig)
      .where(and(
        eq(sysConfig.id, id),
        eq(sysConfig.configKey, configKey),
        eq(sysConfig.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.CONFIG_NOT_FOUND_ERROR),
      })
    }

    await db
      .update(sysConfig)
      .set({
        ...rest,
        updateBy: requireCurrentUser().userName,
      })
      .where(eq(sysConfig.id, id))

    await deleteAppCache([
      systemConfigCacheKey(configKey),
    ])
  },
})
