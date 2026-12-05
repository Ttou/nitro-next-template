import { defineValidatedHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { MAX_UPLOAD_INIT_PER_MINUTE, UPLOAD_RATE_WINDOW_SECONDS } from '~server/core/constants'
import { openAPIResponses } from '~server/lib/openapi'
import { assertRateLimit } from '~server/lib/rate-limit'
import { RequestContext } from '~server/modules/auth/request-context'
import { DirectUploadService } from '~server/modules/storage/storage-direct'
import { storageDirectInitReqSchema, storageDirectSessionResSchema } from '~shared/dtos'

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
      limit: MAX_UPLOAD_INIT_PER_MINUTE,
      windowSeconds: UPLOAD_RATE_WINDOW_SECONDS,
    })

    return await resolve(DirectUploadService).initSession(await event.req.json())
  },
})
