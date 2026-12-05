import { defineValidatedHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { DirectUploadService } from '~server/container/modules/storage/storage-direct'
import { openAPIResponses } from '~server/lib/openapi'
import { assertRateLimit } from '~server/lib/rate-limit'
import { storageDirectInitReqSchema, storageDirectSessionResSchema } from '~shared/dtos'

/** 同一用户每分钟可发起的直传初始化次数上限 */
const MAX_INIT_PER_MINUTE = 60

/** 限流计数窗口（秒） */
const WINDOW_SECONDS = 60

/** 初始化小文件直传：命中秒传直接返回文件，否则下发预签名 PUT 地址 */
export default defineValidatedHandler({
  validate: {
    body: storageDirectInitReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'Storage_directInit',
      tags: ['Storage'],
      summary: '初始化小文件直传',
      responses: openAPIResponses(storageDirectSessionResSchema()),
    },
  },
  async handler(event) {
    // 每次初始化都会签发预签名地址并写缓存，必须按用户限流
    await assertRateLimit({
      key: `storage:direct-init:${resolve(RequestContext).requireCurrentUser().id}`,
      limit: MAX_INIT_PER_MINUTE,
      windowSeconds: WINDOW_SECONDS,
    })

    return await resolve(DirectUploadService).init(await event.req.json())
  },
})
