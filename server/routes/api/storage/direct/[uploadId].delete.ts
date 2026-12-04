import { defineHandler, getRouterParam, HTTPError } from 'nitro/h3'
import { requireLogin } from '~server/modules/auth/guards'
import { abortDirectUpload } from '~server/modules/storage/storage-direct'
import { openAPIResponses } from '~server/openapi/schema'
import { storageChunkIdReqSchema } from '~shared/dtos'

/** 取消小文件直传：删除可能已写入的对象并清理会话 */
export default defineHandler({
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'Storage_directAbort',
      tags: ['Storage'],
      summary: '取消小文件直传',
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

    await abortDirectUpload(parsed.data.uploadId)
  },
})
