import { defineValidatedHandler, getValidatedQuery, HTTPError } from 'nitro/h3'
import { ALLOWED_UPLOAD_CONTENT_TYPES, buildStorageKey } from '~server/constants'
import { deleteObjects, putObject } from '~server/lib/s3'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { uploadStoredFile } from '~server/runtime/storage'
import { detectUploadContentType, resolveUploadContentType } from '~server/runtime/storage-content'
import { receiveUpload } from '~server/runtime/upload'
import { storageUploadQuerySchema, storageUploadResSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum } from '~shared/enums'
import { generateId } from '~shared/utils'

/** 单文件大小上限 */
const MAX_FILE_SIZE = 20 * 1024 * 1024

/** 上传文件：先按文件头确认类型，落盘后登记记录，可选压缩图片 */
export default defineValidatedHandler({
  validate: {
    query: storageUploadQuerySchema(),
  },
  middleware: [
    requireLogin(),
    operLog({
      title: '文件存储',
      businessType: OperLogBusinessTypeEnum.UPLOAD,
      method: 'StorageController_upload',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'StorageController_upload',
      tags: ['存储接口'],
      summary: '上传文件',
      // nitro-openapi-schemas 的自动参数缺少描述，这里按旧文档显式给出
      parameters: [
        {
          name: 'visibility',
          required: false,
          in: 'query',
          description: '可见性，默认 private',
          schema: {
            enum: [
              'public',
              'private',
            ],
            type: 'string',
          },
        },
        {
          name: 'biz',
          required: false,
          in: 'query',
          description: '业务类型，默认 avatars',
          schema: {
            enum: [
              'avatars',
              'images',
              'documents',
              'attachments',
            ],
            type: 'string',
          },
        },
        {
          name: 'compress',
          required: false,
          in: 'query',
          description: '是否压缩图片（仅 JPEG / PNG / WebP）',
          schema: {
            description: '是否压缩图片（仅 JPEG / PNG / WebP）',
            default: 'false',
            type: 'string',
            enum: [
              'true',
              'false',
            ],
          },
        },
      ],
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: {
                file: {
                  type: 'string',
                  format: 'binary',
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(storageUploadResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const query = await getValidatedQuery(event, storageUploadQuerySchema())
    const file = await receiveUpload(event, {
      maxSize: MAX_FILE_SIZE,
      missingMessage: '请选择要上传的文件',
    })
    const detected = detectUploadContentType(file.data)

    if (!detected) {
      throw new HTTPError({
        status: 415,
        message: `File type not allowed. Allowed types: ${ALLOWED_UPLOAD_CONTENT_TYPES.join(', ')}`,
      })
    }

    const { extension } = resolveUploadContentType(detected)
    const key = buildStorageKey(query.visibility, query.biz, generateId(), extension)
    await putObject(key, file.data, detected)

    try {
      return await uploadStoredFile({
        key,
        originalName: file.filename,
        contentType: detected,
        size: file.data.length,
      }, query)
    }
    catch (error) {
      // 登记失败时回收已落盘对象，避免产生孤儿文件
      await deleteObjects(key).catch(() => {})
      throw error
    }
  },
})
