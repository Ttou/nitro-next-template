import { defineValidatedHandler } from 'nitro/h3'
import { requireLogin } from '~server/modules/auth/guards'
import { initDirectUpload } from '~server/modules/storage/storage-direct'
import { openAPIResponses } from '~server/openapi/schema'
import { storageDirectInitReqSchema, storageDirectSessionResSchema } from '~shared/dtos'

/** 初始化小文件直传：命中秒传直接返回文件，否则下发预签名 PUT 地址 */
export default defineValidatedHandler({
  validate: {
    body: storageDirectInitReqSchema(),
  },
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'Storage_directInit',
      tags: ['Storage'],
      summary: '初始化小文件直传',
      responses: openAPIResponses(storageDirectSessionResSchema()),
    },
  },
  async handler(event) {
    return await initDirectUpload(await event.req.json())
  },
})
