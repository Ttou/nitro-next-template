import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDictType } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { db } from '~server/infra/db'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
import { updateSystemDictTypeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按 id + dictType 定位记录后局部更新 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemDictTypeReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DICT_TYPE_UPDATE),
    operLog({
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
    const [oldRecord] = await db
      .select({ id: sysDictType.id })
      .from(sysDictType)
      .where(and(
        eq(sysDictType.id, id),
        eq(sysDictType.dictType, dictType),
        eq(sysDictType.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.DICT_TYPE_NOT_FOUND_ERROR),
      })
    }

    await db
      .update(sysDictType)
      .set({
        ...rest,
        updateBy: requireCurrentUser().userName,
      })
      .where(eq(sysDictType.id, id))
  },
})
