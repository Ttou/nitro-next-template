import { defineValidatedHandler } from 'nitro/h3'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { requireLogin } from '~server/runtime/guards'
import { initChunkUpload } from '~server/runtime/storage-chunk'
import { storageChunkInitReqSchema, storageChunkSessionResSchema } from '~shared/dtos'

/** 初始化分片上传：命中秒传直接返回文件，否则创建存储侧分片任务 */
export default defineValidatedHandler({
  validate: {
    body: storageChunkInitReqSchema(),
  },
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'StorageController_chunkInit',
      tags: ['存储接口'],
      summary: '初始化分片上传',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(storageChunkSessionResSchema()),
        },
      },
    },
  },
  async handler(event) {
    return await initChunkUpload(await event.req.json())
  },
})
