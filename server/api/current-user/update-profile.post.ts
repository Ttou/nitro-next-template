import { eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { updateCurrentUserProfileReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum } from '~shared/enums'

/** 将 DTO 中的可编辑字段覆盖到当前用户记录 */
export default defineValidatedHandler({
  validate: {
    body: updateCurrentUserProfileReqSchema(),
  },
  middleware: [
    OperLogService.operLog({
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
    const currentUser = resolve(RequestContext).requireCurrentUser()
    const data = await event.req.json()

    const [oldRecord] = await resolve(Database).client.select({ id: sysUser.id }).from(sysUser).where(eq(sysUser.id, currentUser.id)).limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR),
      })
    }

    await resolve(Database).client.update(sysUser).set({ ...data }).where(eq(sysUser.id, currentUser.id))
  },
})
