import { eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { db } from '~server/compat/db'
import { ErrorEnum } from '~server/enums'
import { openAPIResponses } from '~server/openapi/schema'
import { requireCurrentUser } from '~server/runtime/context'
import { requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { updateCurrentUserProfileReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum } from '~shared/enums'

/** 将 DTO 中的可编辑字段覆盖到当前用户记录 */
export default defineValidatedHandler({
  validate: {
    body: updateCurrentUserProfileReqSchema(),
  },
  middleware: [
    requireLogin(),
    operLog({
      title: '个人中心',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'CurrentUserController.updateProfile',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'CurrentUser_updateProfile',
      tags: ['CurrentUser'],
      summary: '更新当前用户个人信息',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const currentUser = requireCurrentUser()
    const data = await event.req.json()

    const [oldRecord] = await db
      .select({ id: sysUser.id })
      .from(sysUser)
      .where(eq(sysUser.id, currentUser.id))
      .limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR),
      })
    }

    await db
      .update(sysUser)
      .set({ ...data })
      .where(eq(sysUser.id, currentUser.id))
  },
})
