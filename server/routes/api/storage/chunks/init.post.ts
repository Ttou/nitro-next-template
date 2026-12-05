import { defineValidatedHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { MAX_UPLOAD_INIT_PER_MINUTE, UPLOAD_RATE_WINDOW_SECONDS } from '~server/core/constants'
import { openAPIResponses } from '~server/lib/openapi'
import { assertRateLimit } from '~server/lib/rate-limit'
import { RequestContext } from '~server/modules/auth/request-context'
import { ChunkUploadService } from '~server/modules/storage/storage-chunk'
import { storageChunkInitReqSchema, storageChunkSessionResSchema } from '~shared/dtos'

/** 初始化分片上传：命中秒传直接返回文件，否则创建存储侧分片任务 */
export default defineValidatedHandler({
  validate: {
    body: storageChunkInitReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'Storage_chunkInit',
      tags: ['Storage'],
      summary: '初始化分片上传',
      responses: openAPIResponses(storageChunkSessionResSchema()),
    },
  },
  async handler(event) {
    // 每次初始化都会在存储侧创建分片任务并写缓存，必须按用户限流
    await assertRateLimit({
      key: `storage:chunk-init:${resolve(RequestContext).requireCurrentUser().id}`,
      limit: MAX_UPLOAD_INIT_PER_MINUTE,
      windowSeconds: UPLOAD_RATE_WINDOW_SECONDS,
    })

    return await resolve(ChunkUploadService).initSession(await event.req.json())
  },
})
