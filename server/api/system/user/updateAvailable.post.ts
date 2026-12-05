import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { getDb } from '~server/container/infra/db'
import { getXltInstance } from '~server/container/infra/xlt'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { UserSnapshotService } from '~server/container/modules/auth/user-snapshot'
import { openAPIResponses } from '~server/lib/openapi'
import { operLog } from '~server/modules/log/oper-log'
import { updateSystemUserAvailableReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/**
 * 启用/禁用用户
 *
 * 禁用后强制下线，避免已签发的 token 在有效期内继续访问
 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemUserAvailableReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_USER_TOGGLE_AVAILABLE),
    operLog({
      title: '用户管理',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'SystemUserController_updateAvailable',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemUser_updateAvailable',
      tags: ['SystemUser'],
      summary: '启用或禁用系统用户',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, isAvailable } = await event.req.json()

    const [oldRecord] = await getDb()
      .select({ id: sysUser.id })
      .from(sysUser)
      .where(and(
        eq(sysUser.id, id),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR),
      })
    }

    if (resolve(RequestContext).requireCurrentUser().id === id && isAvailable === YesOrNoEnum.NO) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.USER_CANNOT_DISABLE_SELF_ERROR),
      })
    }

    await getDb()
      .update(sysUser)
      .set({
        isAvailable,
        updateBy: resolve(RequestContext).requireCurrentUser().userName,
      })
      .where(eq(sysUser.id, id))

    if (isAvailable === YesOrNoEnum.NO) {
      await getXltInstance().stpLogic.logoutByLoginId(id)
    }

    resolve(UserSnapshotService).invalidate(id)
  },
})
