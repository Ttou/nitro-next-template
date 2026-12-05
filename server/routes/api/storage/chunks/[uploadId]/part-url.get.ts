import { defineValidatedHandler, getRouterParam, getValidatedQuery, HTTPError } from 'nitro/h3'
import { resolve } from '~server/container'
import { UPLOAD_RATE_WINDOW_SECONDS } from '~server/core/constants'
import { openAPIResponses } from '~server/lib/openapi'
import { assertRateLimit } from '~server/lib/rate-limit'
import { RequestContext } from '~server/modules/auth/request-context'
import { ChunkUploadService } from '~server/modules/storage/storage-chunk'
import { storageChunkIdReqSchema, storageChunkPartQuerySchema, storageChunkPartUrlResSchema } from '~shared/dtos'

/**
 * 同一用户每分钟可签发的分片地址次数上限。
 *
 * 单个文件最多 1GB / 5MB = 205 个分片，放宽到 600 次/分钟以支持并行上传多个大文件。
 */
const MAX_PART_URLS_PER_MINUTE = 600

/** 获取分片预签名上传地址：每次只签一个分片 */
export default defineValidatedHandler({
  validate: {
    query: storageChunkPartQuerySchema(),
  },
  meta: {
    openAPI: {
      operationId: 'Storage_chunkPartUrl',
      tags: ['Storage'],
      summary: '获取分片预签名上传地址',
      parameters: [
        {
          name: 'uploadId',
          required: true,
          in: 'path',
          description: '上传会话 ID',
          schema: {
            type: 'string',
            format: 'uuid',
            pattern: '^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-7[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$',
            description: '上传会话 ID',
          },
        },
        {
          name: 'index',
          required: true,
          in: 'query',
          description: '分片序号，从 0 开始',
          schema: {
            type: 'integer',
            minimum: 0,
            maximum: 9007199254740991,
            description: '分片序号，从 0 开始',
          },
        },
      ],
      responses: openAPIResponses(storageChunkPartUrlResSchema()),
    },
  },
  async handler(event) {
    // 每个分片都要单独签发地址，必须按用户限流，避免刷接口签发大量预签名地址
    await assertRateLimit({
      key: `storage:chunk-part-url:${resolve(RequestContext).requireCurrentUser().id}`,
      limit: MAX_PART_URLS_PER_MINUTE,
      windowSeconds: UPLOAD_RATE_WINDOW_SECONDS,
    })

    const parsed = storageChunkIdReqSchema().safeParse({
      uploadId: getRouterParam(event, 'uploadId'),
    })

    if (!parsed.success) {
      throw new HTTPError({
        status: 400,
        message: parsed.error.issues[0]?.message,
      })
    }

    const { index } = await getValidatedQuery(event, storageChunkPartQuerySchema())

    return await resolve(ChunkUploadService).getPartUrl(parsed.data.uploadId, index)
  },
})
