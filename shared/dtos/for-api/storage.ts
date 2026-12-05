/**
 * 存储接口的 DTO：直传上传、秒传、分片续传、图片裁剪与文件地址换取。
 */
import { z } from 'zod'
import { sysStorageFileEntitySchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page'
import { dateText, enumOf, optionalEnumOf, optionalText, requiredText, uuid } from '~shared/dtos/zod'
import { StorageBizEnum, StorageBizEnumValues, StorageVisibilityEnumValues } from '~shared/enums'
import { defineSchema, lazySchema } from '~shared/utils'

/**
 * 上传文件查询参数
 *
 * 不加 `defineSchema`：查询参数需要内联的 object schema 才能展开成逐个 query 参数
 */
export const storageUploadQuerySchema = lazySchema(() => z.object({
  visibility: enumOf(StorageVisibilityEnumValues, '可见性参数不正确')
    .default('private')
    .describe('可见性，公开文件直连访问，私密文件需换取签名地址'),
  biz: enumOf(StorageBizEnumValues, '业务类型不正确')
    .default(StorageBizEnum.AVATAR)
    .describe('业务类型，作为对象键的二级前缀'),
  compress: z.enum(['true', 'false'])
    .default('false')
    .transform(value => value === 'true')
    .describe('是否压缩图片（仅 JPEG / PNG / WebP）'),
}))

export type IStorageUploadQueryDto = z.infer<ReturnType<typeof storageUploadQuerySchema>>

/**
 * 上传文件响应传输对象
 */
export const storageUploadResSchema = lazySchema(() => defineSchema(z.object({
  id: z.string().describe('文件记录 ID'),
  key: z.string().describe('文件在存储中的路径'),
  visibility: enumOf(StorageVisibilityEnumValues, '可见性参数不正确').describe('可见性'),
  url: z.string().nullable().describe('公开文件的直连地址，私密文件为 null'),
}), { id: 'IStorageUploadResDto' }))

export type IStorageUploadResDto = z.infer<ReturnType<typeof storageUploadResSchema>>

/** 小文件直传大小上限（字节） */
export const STORAGE_DIRECT_MAX_SIZE = 20 * 1024 * 1024

/**
 * 小文件直传初始化请求
 */
export const storageDirectInitReqSchema = lazySchema(() => defineSchema(z.object({
  fileName: requiredText('文件名不能为空').max(255, { error: '文件名过长' }).describe('文件名'),
  size: z.number({ error: '文件大小不能为空' })
    .int()
    .positive({ error: '文件大小必须大于 0' })
    .max(STORAGE_DIRECT_MAX_SIZE, { error: '文件大小超过限制' })
    .describe('文件总大小（字节）'),
  contentType: optionalText().describe('文件类型（MIME）'),
  hash: z.string({ error: '文件哈希格式不正确' })
    .max(64, { error: '文件哈希格式不正确' })
    .nullish()
    .transform(value => value ?? undefined)
    .describe('文件内容 SHA-256，用于秒传'),
  visibility: enumOf(StorageVisibilityEnumValues, '可见性参数不正确')
    .default('private')
    .describe('可见性，公开文件直连访问，私密文件需换取签名地址'),
  biz: enumOf(StorageBizEnumValues, '业务类型不正确')
    .default(StorageBizEnum.ATTACHMENT)
    .describe('业务类型，作为对象键的二级前缀'),
  compress: z.boolean()
    .default(false)
    .describe('是否压缩图片（仅 JPEG / PNG / WebP / AVIF / HEIC）'),
}), { id: 'IStorageDirectInitReqDto' }))

export type IStorageDirectInitReqDto = z.infer<ReturnType<typeof storageDirectInitReqSchema>>

/**
 * 小文件直传初始化响应
 *
 * 命中秒传时 `instant` 为 true 并直接返回已有文件，无需上传。
 */
export const storageDirectSessionResSchema = lazySchema(() => defineSchema(z.object({
  instant: z.boolean().describe('是否命中秒传'),
  file: storageUploadResSchema().nullish().describe('秒传命中的文件'),
  uploadId: z.string().nullish().describe('上传会话 ID'),
  url: z.string().nullish().describe('预签名上传地址'),
  headers: z.record(z.string(), z.string()).nullish().describe('上传时必须携带的请求头'),
  expiresIn: z.number().int().nullish().describe('地址有效期（秒）'),
}), { id: 'IStorageDirectSessionResDto' }))

export type IStorageDirectSessionResDto = z.infer<ReturnType<typeof storageDirectSessionResSchema>>

/**
 * 图片裁剪请求
 */
export const storageImageCropReqSchema = lazySchema(() => defineSchema(z.object({
  x: z.number({ error: '裁剪起点不正确' }).int().min(0, { error: '裁剪起点不正确' }).describe('裁剪起点 X'),
  y: z.number({ error: '裁剪起点不正确' }).int().min(0, { error: '裁剪起点不正确' }).describe('裁剪起点 Y'),
  width: z.number({ error: '裁剪宽度不正确' }).int().positive({ error: '裁剪宽度必须大于 0' }).describe('裁剪宽度'),
  height: z.number({ error: '裁剪高度不正确' }).int().positive({ error: '裁剪高度必须大于 0' }).describe('裁剪高度'),
}), { id: 'IStorageImageCropReqDto' }))

export type IStorageImageCropReqDto = z.infer<ReturnType<typeof storageImageCropReqSchema>>

/**
 * 获取文件访问地址请求参数
 */
export const storageFileUrlReqSchema = lazySchema(() => z.object({
  id: uuid('文件 ID 格式不正确').describe('文件记录 ID'),
}))

export type IStorageFileUrlReqDto = z.infer<ReturnType<typeof storageFileUrlReqSchema>>

/**
 * 获取文件访问地址查询参数
 *
 * 查询参数需要内联的 object schema 才能被展开成逐个 query 参数，因此不设 id。
 */
export const storageFileUrlQuerySchema = lazySchema(() => z.object({
  download: z.enum(['true', 'false'])
    .default('false')
    .transform(value => value === 'true')
    .describe('是否强制下载'),
}))

export type IStorageFileUrlQueryDto = z.infer<ReturnType<typeof storageFileUrlQuerySchema>>

/**
 * 分页查询存储文件请求
 */
export const findStorageFilePageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  originalName: optionalText().describe('文件名'),
  biz: optionalEnumOf(StorageBizEnumValues, '业务类型不正确').describe('业务类型'),
  visibility: optionalEnumOf(StorageVisibilityEnumValues, '可见性参数不正确').describe('可见性'),
  beginTime: dateText('开始时间格式不正确').nullish().transform(value => value ?? undefined).describe('开始时间'),
  endTime: dateText('结束时间格式不正确').nullish().transform(value => value ?? undefined).describe('结束时间'),
}), { id: 'IFindStorageFilePageReqDto' }))

export type IFindStorageFilePageReqDto = z.infer<ReturnType<typeof findStorageFilePageReqSchema>>

export const findStorageFilePageResSchema = lazySchema(() => pageResSchema('IFindStorageFilePageResDto', sysStorageFileEntitySchema().extend({
  ownerName: z.string().nullish().describe('上传者'),
  url: z.string().nullable().describe('预览 / 缩略图地址，公开文件直连，私密文件为临时签名地址'),
})))

export type IFindStorageFilePageResDto = z.infer<ReturnType<typeof findStorageFilePageResSchema>>

/**
 * 文件访问地址响应传输对象
 */
export const storageFileUrlResSchema = lazySchema(() => defineSchema(z.object({
  url: z.string().describe('文件访问地址'),
  expiresIn: z.number().int().nullable().describe('地址有效期（秒），公开文件为 null'),
}), { id: 'IStorageFileUrlResDto' }))

export type IStorageFileUrlResDto = z.infer<ReturnType<typeof storageFileUrlResSchema>>

/** 分片大小下限（字节），S3 分片上传除最后一片外不得小于 5MB */
export const STORAGE_CHUNK_MIN_SIZE = 5 * 1024 * 1024

/** 分片大小上限（字节） */
export const STORAGE_CHUNK_MAX_SIZE = 10 * 1024 * 1024

/** 分片上传文件总大小上限（字节） */
export const STORAGE_CHUNK_UPLOAD_MAX_SIZE = 1024 * 1024 * 1024

/**
 * 初始化分片上传请求
 */
export const storageChunkInitReqSchema = lazySchema(() => defineSchema(z.object({
  fingerprint: requiredText('文件指纹不能为空').max(256, { error: '文件指纹过长' }).describe('文件指纹，用于断点续传'),
  fileName: requiredText('文件名不能为空').max(255, { error: '文件名过长' }).describe('文件名'),
  size: z.number({ error: '文件大小不能为空' })
    .int()
    .positive({ error: '文件大小必须大于 0' })
    .max(STORAGE_CHUNK_UPLOAD_MAX_SIZE, { error: '文件大小超过限制' })
    .describe('文件总大小（字节）'),
  chunkSize: z.number({ error: '分片大小不能为空' })
    .int()
    .min(STORAGE_CHUNK_MIN_SIZE, { error: '分片大小不能小于 5MB' })
    .max(STORAGE_CHUNK_MAX_SIZE, { error: '分片大小不能超过 10MB' })
    .describe('分片大小（字节）'),
  contentType: optionalText().describe('文件类型（MIME），用于确定对象元数据与扩展名'),
  hash: z.string({ error: '文件哈希格式不正确' })
    .max(64, { error: '文件哈希格式不正确' })
    .nullish()
    .transform(value => value ?? undefined)
    .describe('文件内容 SHA-256，用于秒传'),
  visibility: enumOf(StorageVisibilityEnumValues, '可见性参数不正确')
    .default('private')
    .describe('可见性，公开文件直连访问，私密文件需换取签名地址'),
  biz: enumOf(StorageBizEnumValues, '业务类型不正确')
    .default(StorageBizEnum.ATTACHMENT)
    .describe('业务类型，作为对象键的二级前缀'),
}), { id: 'IStorageChunkInitReqDto' }))

export type IStorageChunkInitReqDto = z.infer<ReturnType<typeof storageChunkInitReqSchema>>

/**
 * 分片上传会话响应，断点续传时据此跳过已上传分片
 */
export const storageChunkSessionResSchema = lazySchema(() => defineSchema(z.object({
  uploadId: z.string().describe('上传会话 ID'),
  chunkSize: z.number().int().describe('分片大小（字节）'),
  totalChunks: z.number().int().describe('分片总数'),
  uploadedChunks: z.array(z.number().int()).describe('已上传的分片序号，从 0 开始'),
  uploadedSize: z.number().int().describe('已上传字节数'),
  instant: z.boolean().describe('是否命中秒传'),
  file: storageUploadResSchema().nullish().describe('秒传命中的文件'),
}), { id: 'IStorageChunkSessionResDto' }))

export type IStorageChunkSessionResDto = z.infer<ReturnType<typeof storageChunkSessionResSchema>>

/**
 * 分片序号查询参数
 *
 * 查询参数需要内联的 object schema 才能被展开成逐个 query 参数，因此不设 id
 */
export const storageChunkPartQuerySchema = lazySchema(() => z.object({
  index: z.coerce.number({ error: '分片序号不正确' })
    .int()
    .min(0, { error: '分片序号不正确' })
    .describe('分片序号，从 0 开始'),
}))

export type IStorageChunkPartQueryDto = z.infer<ReturnType<typeof storageChunkPartQuerySchema>>

/**
 * 分片预签名地址响应
 *
 * 客户端拿到地址后直接 PUT 分片内容到存储服务，不经过应用转发。
 */
export const storageChunkPartUrlResSchema = lazySchema(() => defineSchema(z.object({
  url: z.string().describe('分片上传预签名地址'),
  expiresIn: z.number().int().describe('地址有效期（秒）'),
}), { id: 'IStorageChunkPartUrlResDto' }))

export type IStorageChunkPartUrlResDto = z.infer<ReturnType<typeof storageChunkPartUrlResSchema>>

/**
 * 分片上传会话 ID 路径参数
 */
export const storageChunkIdReqSchema = lazySchema(() => z.object({
  uploadId: uuid('上传会话 ID 格式不正确').describe('上传会话 ID'),
}))

export type IStorageChunkIdReqDto = z.infer<ReturnType<typeof storageChunkIdReqSchema>>
