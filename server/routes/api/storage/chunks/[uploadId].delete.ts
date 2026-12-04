import { defineHandler, getRouterParam, HTTPError } from 'nitro/h3'
import { requireLogin } from '~server/modules/auth/guards'
import { abortChunkUpload } from '~server/modules/storage/storage-chunk'
import { openAPIResponses } from '~server/openapi/schema'
import { storageChunkIdReqSchema } from '~shared/dtos'

/** 取消分片上传，回收存储侧已上传分片 */
export default defineHandler({
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'Storage_chunkAbort',
      tags: ['Storage'],
      summary: '取消分片上传',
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
      ],
      responses: openAPIResponses(),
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

    await abortChunkUpload(parsed.data.uploadId)
  },
})
