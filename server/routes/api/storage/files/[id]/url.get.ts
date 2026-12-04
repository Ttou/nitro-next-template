import { defineValidatedHandler, getRouterParam, getValidatedQuery, HTTPError } from 'nitro/h3'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { requireLogin } from '~server/runtime/guards'
import { getStorageFileUrl } from '~server/runtime/storage'
import { storageFileUrlQuerySchema, storageFileUrlReqSchema, storageFileUrlResSchema } from '~shared/dtos'

/** 获取文件访问地址：公开文件直连，私密文件校验归属后签发临时地址 */
export default defineValidatedHandler({
  validate: {
    query: storageFileUrlQuerySchema(),
  },
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'StorageController_getFileUrl',
      tags: ['存储接口'],
      summary: '获取文件访问地址',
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
        {
          name: 'download',
          required: false,
          in: 'query',
          description: '是否强制下载',
          schema: {
            description: '是否强制下载',
            default: 'false',
            type: 'string',
            enum: [
              'true',
              'false',
            ],
          },
        },
      ],
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(storageFileUrlResSchema()),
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

    const { download } = await getValidatedQuery(event, storageFileUrlQuerySchema())

    return await getStorageFileUrl(parsed.data.id, download)
  },
})
