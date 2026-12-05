import { defineValidatedHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { DirectUploadService } from '~server/container/modules/storage/storage-direct'
import { openAPIResponses } from '~server/lib/openapi'
import { storageDirectInitReqSchema, storageDirectSessionResSchema } from '~shared/dtos'

/** 初始化小文件直传：命中秒传直接返回文件，否则下发预签名 PUT 地址 */
export default defineValidatedHandler({
  validate: {
    body: storageDirectInitReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'Storage_directInit',
      tags: ['Storage'],
      summary: '初始化小文件直传',
      responses: openAPIResponses(storageDirectSessionResSchema()),
    },
  },
  async handler(event) {
    return await resolve(DirectUploadService).init(await event.req.json())
  },
})
