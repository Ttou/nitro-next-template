import { defineValidatedHandler } from 'nitro/h3'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { findUsersPage } from '~server/modules/auth/user-query'
import { openAPIResponses } from '~server/openapi/schema'
import { findSystemUserPageReqSchema, findSystemUserPageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询用户，按当前登录人的数据权限过滤，并支持按部门筛选 */
export default defineValidatedHandler({
  validate: {
    body: findSystemUserPageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_USER_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemUser_findPage',
      tags: ['SystemUser'],
      summary: '查询系统用户分页列表',
      responses: openAPIResponses(findSystemUserPageResSchema()),
    },
  },
  async handler(event) {
    return await findUsersPage(await event.req.json())
  },
})
