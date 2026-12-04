import { and, count, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relUserPost, sysPost, sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { db } from '~server/infra/db'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 软删除岗位，仍被用户引用时拒绝 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_POST_REMOVE),
    operLog({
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
    const oldRecords = await db
      .select({ id: sysPost.id })
      .from(sysPost)
      .where(and(
        inArray(sysPost.id, ids),
        eq(sysPost.isDelete, YesOrNoEnum.NO),
      ))

    if (oldRecords.length === 0) {
      return
    }

    const postIds = oldRecords.map(item => item.id)
    const [userRow] = await db
      .select({
        value: count(),
      })
      .from(sysUser)
      .where(and(
        eq(sysUser.isDelete, YesOrNoEnum.NO),
        inArray(sysUser.id, db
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

    await db
      .update(sysPost)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: requireCurrentUser().userName,
      })
      .where(inArray(sysPost.id, postIds))
  },
})
