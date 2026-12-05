import { defineHandler, HTTPError } from 'nitro/h3'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { openAPIResponses } from '~server/lib/openapi'
import { currentUserGetInfoResSchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'

/** 获取当前用户信息（金样：登录 → 快照 → 业务查询 → OpenAPI 元数据） */
export default defineHandler({
  meta: {
    openAPI: {
      operationId: 'CurrentUser_getInfo',
      tags: ['CurrentUser'],
      summary: '获取当前用户信息',
      responses: openAPIResponses(currentUserGetInfoResSchema()),
    },
  },
  async handler() {
    const currentUser = resolve(RequestContext).requireCurrentUser()

    // 按主键查并带上软删过滤：令牌有效但账号已被删除时必须 401，而不是把 null 展开成空对象返回
    const userInfo = await resolve(Database).client.query.sysUser.findFirst({
      where: { id: currentUser.id, isDelete: YesOrNoEnum.NO },
      columns: { password: false },
      with: {
        roles: {
          with: { menus: true },
        },
        depts: true,
      },
    })

    if (!userInfo) {
      throw new HTTPError({
        status: 401,
        message: ErrorEnum.label(ErrorEnum.TOKEN_INVALID_ERROR),
      })
    }

    return {
      ...userInfo,
      passwordExpired: currentUser.passwordExpired,
    }
  },
})
