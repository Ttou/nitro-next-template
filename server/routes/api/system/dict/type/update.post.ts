import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDictType } from '~db/schema'
import { db } from '~server/compat/db'
import { ErrorEnum } from '~server/enums'
import { requireCurrentUser } from '~server/runtime/context'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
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
      operationId: 'SystemDictTypeController_update',
      tags: ['SystemDictType'],
      summary: '更新字典类型',
      responses: {
        200: {
          description: '请求成功',
        },
      },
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
