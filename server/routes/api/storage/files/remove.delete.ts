import { defineValidatedHandler } from 'nitro/h3'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { removeStorageFiles } from '~server/runtime/storage'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 删除存储文件记录与对象，对象删除失败由孤儿清理兜底 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_STORAGE_REMOVE),
    operLog({
      title: '文件存储',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'StorageController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'StorageController_remove',
      tags: ['存储接口'],
      summary: '删除存储文件',
      responses: {
        200: {
          description: '请求成功',
        },
      },
    },
  },
  async handler(event) {
    await removeStorageFiles(await event.req.json())
  },
})
