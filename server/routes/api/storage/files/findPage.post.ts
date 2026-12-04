import { defineValidatedHandler } from 'nitro/h3'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findStorageFilePage } from '~server/runtime/storage'
import { findStorageFilePageReqSchema, findStorageFilePageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询存储文件，附带上传者与预览地址 */
export default defineValidatedHandler({
  validate: {
    body: findStorageFilePageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_STORAGE_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'StorageController_findPage',
      tags: ['存储接口'],
      summary: '查询存储文件分页列表',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findStorageFilePageResSchema()),
        },
      },
    },
  },
  async handler(event) {
    return await findStorageFilePage(await event.req.json())
  },
})
