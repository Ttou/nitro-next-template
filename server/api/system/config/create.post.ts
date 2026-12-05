import { eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { getDb } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { openAPIResponses } from '~server/lib/openapi'
import { operLog } from '~server/modules/log/oper-log'
import { createSystemConfigReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 新建配置；configKey 已存在（含软删除记录）时抛错 */
export default defineValidatedHandler({
  validate: {
    body: createSystemConfigReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_CONFIG_CREATE),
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
    const [oldRecord] = await getDb()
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

    await getDb()
      .insert(sysConfig)
      .values({
        ...dto,
        isBuiltin: dto.isBuiltin ?? YesOrNoEnum.NO,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        createBy: resolve(RequestContext).requireCurrentUser().userName,
      })
  },
})
