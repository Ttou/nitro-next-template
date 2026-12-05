import { and, inArray, sql } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysNotice, sysNoticeRead } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { NoticeService } from '~server/container/modules/notice/notices'
import { openAPIResponses } from '~server/lib/openapi'
import { readCurrentUserNoticesReqSchema, readCurrentUserNoticesResSchema } from '~shared/dtos'

/** 标记通知已读；all 为 true 时标记全部已发布公告 */
export default defineValidatedHandler({
  validate: {
    body: readCurrentUserNoticesReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'CurrentUser_readNotices',
      tags: ['CurrentUser'],
      summary: '标记当前用户通知已读',
      responses: openAPIResponses(readCurrentUserNoticesResSchema()),
    },
  },
  async handler(event) {
    const userId = resolve(RequestContext).requireCurrentUser().id
    const { all, ids } = await event.req.json()

    // insert ... select 在库内直接生成已读记录，避免把公告 ID 拉回应用层逐条插入
    await resolve(Database).client.execute(sql`
      insert ignore into ${sysNoticeRead}
        (${sql.identifier('id')}, ${sql.identifier('user_id')}, ${sql.identifier('notice_id')}, ${sql.identifier('created_at')}, ${sql.identifier('updated_at')}, ${sql.identifier('read_at')})
      select uuid(), ${userId}, ${sysNotice.id}, now(), now(), now()
      from ${sysNotice}
      where ${and(
        resolve(NoticeService).publishedWhere(),
        all
          ? undefined
          : inArray(sysNotice.id, ids),
      )}
    `)

    return {
      unreadTotal: await resolve(NoticeService).countUnread(userId),
    }
  },
})
