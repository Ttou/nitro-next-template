import { defineHandler, getRouterParam, HTTPError } from 'nitro/h3'
import { requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { completeDirectUpload } from '~server/modules/storage/storage-direct'
import { openAPIResponses } from '~server/openapi/schema'
import { storageChunkIdReqSchema, storageUploadResSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum } from '~shared/enums'

/** 完成小文件直传：校验对象后登记文件记录 */
export default defineHandler({
  middleware: [
    requireLogin(),
    operLog({
      title: '文件存储',
      businessType: OperLogBusinessTypeEnum.UPLOAD,
      method: 'StorageController_directComplete',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'Storage_directComplete',
      tags: ['Storage'],
      summary: '完成小文件直传',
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

    return await completeDirectUpload(parsed.data.uploadId)
  },
})
