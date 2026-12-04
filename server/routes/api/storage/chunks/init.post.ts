import { defineValidatedHandler } from 'nitro/h3'
import { requireLogin } from '~server/modules/auth/guards'
import { initChunkUpload } from '~server/modules/storage/storage-chunk'
import { openAPIResponses } from '~server/openapi/schema'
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
      operationId: 'Storage_chunkInit',
      tags: ['Storage'],
      summary: '初始化分片上传',
      responses: openAPIResponses(storageChunkSessionResSchema()),
    },
  },
  async handler(event) {
    return await initChunkUpload(await event.req.json())
  },
})
