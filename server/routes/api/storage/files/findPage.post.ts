import { defineValidatedHandler } from 'nitro/h3'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { findStorageFilePage } from '~server/modules/storage/storage'
import { openAPIResponses } from '~server/openapi/schema'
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
      operationId: 'Storage_findPage',
      tags: ['Storage'],
      summary: '查询存储文件分页列表',
      responses: openAPIResponses(findStorageFilePageResSchema()),
    },
  },
  async handler(event) {
    return await findStorageFilePage(await event.req.json())
  },
})
