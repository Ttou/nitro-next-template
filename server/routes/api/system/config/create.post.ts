import { eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { db } from '~server/compat/db'
import { ErrorEnum } from '~server/enums'
import { openAPIResponses } from '~server/openapi/schema'
import { requireCurrentUser } from '~server/runtime/context'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { createSystemConfigReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 新建配置；configKey 已存在（含软删除记录）时抛错 */
export default defineValidatedHandler({
  validate: {
    body: createSystemConfigReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_CONFIG_CREATE),
    operLog({
      title: '配置管理',
      businessType: OperLogBusinessTypeEnum.INSERT,
      method: 'SystemConfigController_create',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemConfig_create',
      tags: ['SystemConfig'],
      summary: '创建系统配置',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const dto = await event.req.json()
    const [oldRecord] = await db
      .select({ id: sysConfig.id })
      .from(sysConfig)
      .where(eq(sysConfig.configKey, dto.configKey))
      .limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.CONFIG_EXIST_ERROR),
      })
    }

    await db
      .insert(sysConfig)
      .values({
        ...dto,
        isBuiltin: dto.isBuiltin ?? YesOrNoEnum.NO,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        createBy: requireCurrentUser().userName,
      })
  },
})
