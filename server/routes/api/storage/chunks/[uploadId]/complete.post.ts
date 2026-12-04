import { defineHandler, getRouterParam, HTTPError } from 'nitro/h3'
import { requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { completeChunkUpload } from '~server/modules/storage/storage-chunk'
import { openAPIResponses } from '~server/openapi/schema'
import { storageChunkIdReqSchema, storageUploadResSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum } from '~shared/enums'

/** 合并分片：校验完整性后合并，并按文件头确认类型 */
export default defineHandler({
  middleware: [
    requireLogin(),
    operLog({
      title: '文件存储',
      businessType: OperLogBusinessTypeEnum.UPLOAD,
      method: 'StorageController_chunkComplete',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'Storage_chunkComplete',
      tags: ['Storage'],
      summary: '合并分片',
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
      responses: openAPIResponses(storageUploadResSchema()),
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

    return await completeChunkUpload(parsed.data.uploadId)
  },
})
