import { defineValidatedHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { ChunkUploadService } from '~server/container/modules/storage/storage-chunk'
import { openAPIResponses } from '~server/lib/openapi'
import { assertRateLimit } from '~server/lib/rate-limit'
import { storageChunkInitReqSchema, storageChunkSessionResSchema } from '~shared/dtos'

/** 同一用户每分钟可发起的分片上传初始化次数上限 */
const MAX_INIT_PER_MINUTE = 60

/** 限流计数窗口（秒） */
const WINDOW_SECONDS = 60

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
      limit: MAX_INIT_PER_MINUTE,
      windowSeconds: WINDOW_SECONDS,
    })

    return await resolve(ChunkUploadService).init(await event.req.json())
  },
})
