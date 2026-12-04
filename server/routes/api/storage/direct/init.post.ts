import { defineValidatedHandler } from 'nitro/h3'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { requireLogin } from '~server/runtime/guards'
import { initDirectUpload } from '~server/runtime/storage-direct'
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
      operationId: 'StorageController_directInit',
      tags: ['存储接口'],
      summary: '初始化小文件直传',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(storageDirectSessionResSchema()),
        },
      },
    },
  },
  async handler(event) {
    return await initDirectUpload(await event.req.json())
  },
})
