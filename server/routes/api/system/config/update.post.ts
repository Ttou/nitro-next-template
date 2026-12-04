import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { db } from '~server/compat/db'
import { ErrorEnum, systemConfigCacheKey } from '~server/enums'
import { deleteAppCache } from '~server/runtime/cache'
import { requireCurrentUser } from '~server/runtime/context'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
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
      operationId: 'SystemConfigController_update',
      tags: ['SystemConfig'],
      summary: '更新系统配置',
      responses: {
        200: {
          description: '请求成功',
        },
      },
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
