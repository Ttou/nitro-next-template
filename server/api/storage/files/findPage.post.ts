import { defineValidatedHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { StorageFileService } from '~server/container/modules/storage/storage-file'
import { openAPIResponses } from '~server/lib/openapi'
import { findStorageFilePageReqSchema, findStorageFilePageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询存储文件，附带上传者与预览地址 */
export default defineValidatedHandler({
  validate: {
    body: findStorageFilePageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_STORAGE_FIND_PAGE),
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
    return await resolve(StorageFileService).findPage(await event.req.json())
  },
})
