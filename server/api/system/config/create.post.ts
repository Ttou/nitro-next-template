import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { createSystemConfigReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 新建配置；未删除的 configKey 已存在时抛错 */
export default defineValidatedHandler({
  validate: {
    body: createSystemConfigReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_CONFIG_CREATE),
    OperLogService.operLog({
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
    // 只和未删除的记录比对：唯一索引已含 is_delete，软删的同 key 配置不占用名额
    const [oldRecord] = await resolve(Database).client.select({ id: sysConfig.id }).from(sysConfig).where(and(
      eq(sysConfig.isDelete, YesOrNoEnum.NO),
      eq(sysConfig.configKey, dto.configKey),
    )).limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.CONFIG_EXIST_ERROR),
      })
    }

    await resolve(Database).client.insert(sysConfig).values({
      ...dto,
      isBuiltin: dto.isBuiltin ?? YesOrNoEnum.NO,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
      createBy: resolve(RequestContext).requireCurrentUser().userName,
    })
  },
})
