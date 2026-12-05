import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDictType } from '~db/schema'
import { resolve } from '~server/container'
import { ErrorEnum } from '~server/core/constants/enums'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { RequestContext } from '~server/modules/auth/request-context'
import { OperLogService } from '~server/modules/log/oper-log'
import { updateSystemDictTypeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按 id + dictType 定位记录后局部更新 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemDictTypeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DICT_TYPE_UPDATE),
    OperLogService.withOperLog({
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
    const { id, dictType, ...remainingFields } = await event.req.json()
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
      ...remainingFields,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(eq(sysDictType.id, id))
  },
})
