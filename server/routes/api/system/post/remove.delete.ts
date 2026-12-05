import { and, count, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relUserPost, sysPost, sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { softDeleteKey } from '~server/lib/soft-delete'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 软删除岗位，仍被用户引用时拒绝 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_POST_REMOVE),
    OperLogService.operLog({
      title: '岗位管理',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'SystemPostController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPost_remove',
      tags: ['SystemPost'],
      summary: '删除岗位',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()
    const oldRecords = await resolve(Database).client.select({ id: sysPost.id }).from(sysPost).where(and(
      inArray(sysPost.id, ids),
      eq(sysPost.isDelete, YesOrNoEnum.NO),
    ))

    if (oldRecords.length === 0) {
      return
    }

    const postIds = oldRecords.map(item => item.id)
    const [userRow] = await resolve(Database).client.select({
      value: count(),
    }).from(sysUser).where(and(
      eq(sysUser.isDelete, YesOrNoEnum.NO),
      inArray(sysUser.id, resolve(Database).client
        .select({ userId: relUserPost.userId })
        .from(relUserPost)
        .where(inArray(relUserPost.postId, postIds))),
    ))

    if ((userRow?.value ?? 0) > 0) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.POST_IN_USE_ERROR),
      })
    }

    await resolve(Database).client.update(sysPost).set({
      isDelete: YesOrNoEnum.YES,
      // 唯一索引含 is_delete，软删行会占住 (key, '1')，不改写则同一 postKey 第二次软删必然冲突
      postKey: softDeleteKey(sysPost.postKey, sysPost.id),
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(and(
      inArray(sysPost.id, postIds),
      eq(sysPost.isDelete, YesOrNoEnum.NO),
    ))
  },
})
