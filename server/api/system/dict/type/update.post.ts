import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDictType } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { updateSystemDictTypeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按 id + dictType 定位记录后局部更新 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemDictTypeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DICT_TYPE_UPDATE),
    OperLogService.operLog({
      title: '字典类型',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'SystemDictTypeController_update',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictType_update',
      tags: ['SystemDictType'],
      summary: '更新字典类型',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, dictType, ...rest } = await event.req.json()
    const [oldRecord] = await resolve(Database).client.select({ id: sysDictType.id }).from(sysDictType).where(and(
      eq(sysDictType.id, id),
      eq(sysDictType.dictType, dictType),
      eq(sysDictType.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.DICT_TYPE_NOT_FOUND_ERROR),
      })
    }

    await resolve(Database).client.update(sysDictType).set({
      ...rest,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(eq(sysDictType.id, id))
  },
})
