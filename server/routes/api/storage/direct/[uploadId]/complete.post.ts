import { defineHandler, getRouterParam, HTTPError } from 'nitro/h3'
import { resolve } from '~server/container'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { DirectUploadService } from '~server/container/modules/storage/storage-direct'
import { openAPIResponses } from '~server/lib/openapi'
import { storageChunkIdReqSchema, storageUploadResSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum } from '~shared/enums'

/** 完成小文件直传：校验对象后登记文件记录 */
export default defineHandler({
  middleware: [
    OperLogService.operLog({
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

    return await resolve(DirectUploadService).complete(parsed.data.uploadId)
  },
})
