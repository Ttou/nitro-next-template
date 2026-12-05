import { defineValidatedHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { StorageFileService } from '~server/container/modules/storage/storage-file'
import { openAPIResponses } from '~server/lib/openapi'
import { operLog } from '~server/modules/log/oper-log'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 删除存储文件记录与对象，对象删除失败由孤儿清理兜底 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_STORAGE_REMOVE),
    operLog({
      title: '文件存储',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'StorageController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'Storage_remove',
      tags: ['Storage'],
      summary: '删除存储文件',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    await resolve(StorageFileService).remove(await event.req.json())
  },
})
