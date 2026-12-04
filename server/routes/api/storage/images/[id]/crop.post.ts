import { defineValidatedHandler, getRouterParam, HTTPError } from 'nitro/h3'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { cropStorageImage } from '~server/runtime/storage'
import { storageFileUrlReqSchema, storageImageCropReqSchema, storageUploadResSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum } from '~shared/enums'

/** 裁剪图片：结果编码为 WebP 并登记为新文件，原文件保留 */
export default defineValidatedHandler({
  validate: {
    body: storageImageCropReqSchema(),
  },
  middleware: [
    requireLogin(),
    operLog({
      title: '文件存储',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'StorageController_cropImage',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'StorageController_cropImage',
      tags: ['存储接口'],
      summary: '裁剪图片',
      parameters: [
        {
          name: 'id',
          required: true,
          in: 'path',
          description: '文件记录 ID',
          schema: {
            type: 'string',
            format: 'uuid',
            pattern: '^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-7[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$',
            description: '文件记录 ID',
          },
        },
      ],
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(storageUploadResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const parsed = storageFileUrlReqSchema().safeParse({
      id: getRouterParam(event, 'id'),
    })

    if (!parsed.success) {
      throw new HTTPError({
        status: 400,
        message: parsed.error.issues[0]?.message,
      })
    }

    return await cropStorageImage(parsed.data.id, await event.req.json())
  },
})
