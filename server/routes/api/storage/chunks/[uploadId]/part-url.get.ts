import { defineValidatedHandler, getRouterParam, getValidatedQuery, HTTPError } from 'nitro/h3'
import { requireLogin } from '~server/modules/auth/guards'
import { getChunkPartUrl } from '~server/modules/storage/storage-chunk'
import { openAPIResponses } from '~server/openapi/schema'
import { storageChunkIdReqSchema, storageChunkPartQuerySchema, storageChunkPartUrlResSchema } from '~shared/dtos'

/** 获取分片预签名上传地址：每次只签一个分片 */
export default defineValidatedHandler({
  validate: {
    query: storageChunkPartQuerySchema(),
  },
  middleware: [
    requireLogin(),
  ],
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

    return await getChunkPartUrl(parsed.data.uploadId, index)
  },
})
