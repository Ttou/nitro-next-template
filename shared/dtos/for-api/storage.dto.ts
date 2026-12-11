/**
 * 存储接口的 DTO：直传上传、秒传、分片续传、图片裁剪与文件地址换取。
 */
import type { IStorageBizEnum, IStorageVisibilityEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import { IsBoolean, IsDateString, IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator'
import { SysStorageFileEntityDto } from '~shared/dtos/for-db'
import { StorageBizEnum, StorageBizEnumValues, StorageVisibilityEnum, StorageVisibilityEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'

/**
 * 上传文件查询参数
 */
export class StorageUploadQueryDto {
  @ApiPropertyOptional({
    description: '可见性，公开文件直连访问，私密文件需换取签名地址',
    enum: StorageVisibilityEnumValues,
    default: StorageVisibilityEnum.PRIVATE,
  })
  @IsOptional()
  @IsEnumValues(StorageVisibilityEnumValues, { message: '可见性参数不正确' })
  visibility: IStorageVisibilityEnum = StorageVisibilityEnum.PRIVATE

  @ApiPropertyOptional({
    description: '业务类型，作为对象键的二级前缀',
    enum: StorageBizEnumValues,
    default: StorageBizEnum.AVATAR,
  })
  @IsOptional()
  @IsEnumValues(StorageBizEnumValues, { message: '业务类型不正确' })
  biz: IStorageBizEnum = StorageBizEnum.AVATAR

  @ApiPropertyOptional({ description: '是否压缩图片（仅 JPEG / PNG / WebP）', default: false })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  compress: boolean = false
}

/**
 * 上传文件响应传输对象
 */
export class StorageUploadResDto {
  @ApiProperty({ description: '文件记录 ID' })
  id!: string

  @ApiProperty({ description: '文件在存储中的路径' })
  key!: string

  @ApiProperty({ description: '可见性', enum: StorageVisibilityEnumValues })
  visibility!: IStorageVisibilityEnum

  @ApiProperty({ description: '公开文件的直连地址，私密文件为 null', type: String, nullable: true })
  url!: string | null
}

/** 小文件直传大小上限（字节） */
export const STORAGE_DIRECT_MAX_SIZE = 20 * 1024 * 1024

/**
 * 小文件直传初始化请求
 */
export class StorageDirectInitReqDto {
  @ApiProperty({ description: '文件名' })
  @IsString()
  @IsNotEmpty({ message: '文件名不能为空' })
  @MaxLength(255, { message: '文件名过长' })
  fileName!: string

  @ApiProperty({ description: '文件总大小（字节）', type: Number })
  @IsInt({ message: '文件大小不能为空' })
  @IsPositive({ message: '文件大小必须大于 0' })
  @Max(STORAGE_DIRECT_MAX_SIZE, { message: '文件大小超过限制' })
  size!: number

  @ApiPropertyOptional({ description: '文件类型（MIME）' })
  @IsOptional()
  @IsString()
  contentType?: string

  @ApiPropertyOptional({ description: '文件内容 SHA-256，用于秒传' })
  @IsOptional()
  @IsString({ message: '文件哈希格式不正确' })
  @MaxLength(64, { message: '文件哈希格式不正确' })
  hash?: string

  @ApiPropertyOptional({
    description: '可见性，公开文件直连访问，私密文件需换取签名地址',
    enum: StorageVisibilityEnumValues,
    default: StorageVisibilityEnum.PRIVATE,
  })
  @IsOptional()
  @IsEnumValues(StorageVisibilityEnumValues, { message: '可见性参数不正确' })
  visibility: IStorageVisibilityEnum = StorageVisibilityEnum.PRIVATE

  @ApiPropertyOptional({
    description: '业务类型，作为对象键的二级前缀',
    enum: StorageBizEnumValues,
    default: StorageBizEnum.ATTACHMENT,
  })
  @IsOptional()
  @IsEnumValues(StorageBizEnumValues, { message: '业务类型不正确' })
  biz: IStorageBizEnum = StorageBizEnum.ATTACHMENT

  @ApiPropertyOptional({ description: '是否压缩图片（仅 JPEG / PNG / WebP / AVIF / HEIC）', default: false })
  @IsOptional()
  @IsBoolean()
  compress: boolean = false
}

/**
 * 小文件直传初始化响应
 *
 * 命中秒传时 `instant` 为 true 并直接返回已有文件，无需上传。
 */
export class StorageDirectSessionResDto {
  @ApiProperty({ description: '是否命中秒传' })
  instant!: boolean

  @ApiPropertyOptional({
    description: '秒传命中的文件',
    type: () => StorageUploadResDto,
  })
  file?: StorageUploadResDto | null

  @ApiPropertyOptional({ description: '上传会话 ID', type: String, nullable: true })
  uploadId?: string | null

  @ApiPropertyOptional({ description: '预签名上传地址', type: String, nullable: true })
  url?: string | null

  @ApiPropertyOptional({
    description: '上传时必须携带的请求头',
    type: 'object',
    additionalProperties: { type: 'string' },
    nullable: true,
  })
  headers?: Record<string, string> | null

  @ApiPropertyOptional({ description: '地址有效期（秒）', type: Number, nullable: true })
  expiresIn?: number | null
}

/**
 * 图片裁剪请求
 */
export class StorageImageCropReqDto {
  @ApiProperty({ description: '裁剪起点 X', type: Number })
  @IsInt({ message: '裁剪起点不正确' })
  @Min(0, { message: '裁剪起点不正确' })
  x!: number

  @ApiProperty({ description: '裁剪起点 Y', type: Number })
  @IsInt({ message: '裁剪起点不正确' })
  @Min(0, { message: '裁剪起点不正确' })
  y!: number

  @ApiProperty({ description: '裁剪宽度', type: Number })
  @IsInt({ message: '裁剪宽度不正确' })
  @IsPositive({ message: '裁剪宽度必须大于 0' })
  width!: number

  @ApiProperty({ description: '裁剪高度', type: Number })
  @IsInt({ message: '裁剪高度不正确' })
  @IsPositive({ message: '裁剪高度必须大于 0' })
  height!: number
}

/**
 * 获取文件访问地址请求参数
 */
export class StorageFileUrlReqDto {
  @ApiProperty({ description: '文件记录 ID' })
  @IsUUID('7', { message: '文件 ID 格式不正确' })
  id!: string
}

/**
 * 获取文件访问地址查询参数
 */
export class StorageFileUrlQueryDto {
  @ApiPropertyOptional({ description: '是否强制下载', default: false })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  download: boolean = false
}

/**
 * 分页查询存储文件请求
 */
export class FindStorageFilePageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '文件名' })
  @IsOptional()
  @IsString()
  originalName?: string

  @ApiPropertyOptional({ description: '业务类型', enum: StorageBizEnumValues })
  @IsOptional()
  @IsEnumValues(StorageBizEnumValues, { message: '业务类型不正确' })
  biz?: IStorageBizEnum

  @ApiPropertyOptional({ description: '可见性', enum: StorageVisibilityEnumValues })
  @IsOptional()
  @IsEnumValues(StorageVisibilityEnumValues, { message: '可见性参数不正确' })
  visibility?: IStorageVisibilityEnum

  @ApiPropertyOptional({ description: '开始时间' })
  @IsOptional()
  @IsDateString({}, { message: '开始时间格式不正确' })
  beginTime?: string

  @ApiPropertyOptional({ description: '结束时间' })
  @IsOptional()
  @IsDateString({}, { message: '结束时间格式不正确' })
  endTime?: string
}

/**
 * 存储文件分页项响应传输对象
 */
class FindStorageFilePageItemResDto extends SysStorageFileEntityDto {
  @ApiPropertyOptional({ description: '上传者', type: String, nullable: true })
  ownerName?: string | null

  @ApiProperty({ description: '预览 / 缩略图地址，公开文件直连，私密文件为临时签名地址', type: String, nullable: true })
  url!: string | null
}

export class FindStorageFilePageResDto extends PageResDto<FindStorageFilePageItemResDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [FindStorageFilePageItemResDto],
  })
  override data: FindStorageFilePageItemResDto[] = []
}

/**
 * 文件访问地址响应传输对象
 */
export class StorageFileUrlResDto {
  @ApiProperty({ description: '文件访问地址' })
  url!: string

  @ApiProperty({ description: '地址有效期（秒），公开文件为 null', type: Number, nullable: true })
  expiresIn!: number | null
}

/** 分片大小下限（字节），S3 分片上传除最后一片外不得小于 5MB */
export const STORAGE_CHUNK_MIN_SIZE = 5 * 1024 * 1024

/** 分片大小上限（字节） */
export const STORAGE_CHUNK_MAX_SIZE = 10 * 1024 * 1024

/** 分片上传文件总大小上限（字节） */
export const STORAGE_CHUNK_UPLOAD_MAX_SIZE = 1024 * 1024 * 1024

/**
 * 初始化分片上传请求
 */
export class StorageChunkInitReqDto {
  @ApiProperty({ description: '文件指纹，用于断点续传' })
  @IsString()
  @IsNotEmpty({ message: '文件指纹不能为空' })
  @MaxLength(256, { message: '文件指纹过长' })
  fingerprint!: string

  @ApiProperty({ description: '文件名' })
  @IsString()
  @IsNotEmpty({ message: '文件名不能为空' })
  @MaxLength(255, { message: '文件名过长' })
  fileName!: string

  @ApiProperty({ description: '文件总大小（字节）', type: Number })
  @IsInt({ message: '文件大小不能为空' })
  @IsPositive({ message: '文件大小必须大于 0' })
  @Max(STORAGE_CHUNK_UPLOAD_MAX_SIZE, { message: '文件大小超过限制' })
  size!: number

  @ApiProperty({ description: '分片大小（字节）', type: Number })
  @IsInt({ message: '分片大小不能为空' })
  @Min(STORAGE_CHUNK_MIN_SIZE, { message: '分片大小不能小于 5MB' })
  @Max(STORAGE_CHUNK_MAX_SIZE, { message: '分片大小不能超过 10MB' })
  chunkSize!: number

  @ApiPropertyOptional({ description: '文件类型（MIME），用于确定对象元数据与扩展名' })
  @IsOptional()
  @IsString()
  contentType?: string

  @ApiPropertyOptional({ description: '文件内容 SHA-256，用于秒传' })
  @IsOptional()
  @IsString({ message: '文件哈希格式不正确' })
  @MaxLength(64, { message: '文件哈希格式不正确' })
  hash?: string

  @ApiPropertyOptional({
    description: '可见性，公开文件直连访问，私密文件需换取签名地址',
    enum: StorageVisibilityEnumValues,
    default: StorageVisibilityEnum.PRIVATE,
  })
  @IsOptional()
  @IsEnumValues(StorageVisibilityEnumValues, { message: '可见性参数不正确' })
  visibility: IStorageVisibilityEnum = StorageVisibilityEnum.PRIVATE

  @ApiPropertyOptional({
    description: '业务类型，作为对象键的二级前缀',
    enum: StorageBizEnumValues,
    default: StorageBizEnum.ATTACHMENT,
  })
  @IsOptional()
  @IsEnumValues(StorageBizEnumValues, { message: '业务类型不正确' })
  biz: IStorageBizEnum = StorageBizEnum.ATTACHMENT
}

/**
 * 分片上传会话响应，断点续传时据此跳过已上传分片
 */
export class StorageChunkSessionResDto {
  @ApiProperty({ description: '上传会话 ID' })
  uploadId!: string

  @ApiProperty({ description: '分片大小（字节）', type: Number })
  chunkSize!: number

  @ApiProperty({ description: '分片总数', type: Number })
  totalChunks!: number

  @ApiProperty({
    description: '已上传的分片序号，从 0 开始',
    type: [Number],
  })
  uploadedChunks!: number[]

  @ApiProperty({ description: '已上传字节数', type: Number })
  uploadedSize!: number

  @ApiProperty({ description: '是否命中秒传' })
  instant!: boolean

  @ApiPropertyOptional({
    description: '秒传命中的文件',
    type: () => StorageUploadResDto,
  })
  file?: StorageUploadResDto | null
}

/**
 * 分片序号查询参数
 */
export class StorageChunkPartQueryDto {
  @ApiProperty({ description: '分片序号，从 0 开始', type: Number })
  @Type(() => Number)
  @IsInt({ message: '分片序号不正确' })
  @Min(0, { message: '分片序号不正确' })
  index!: number
}

/**
 * 分片预签名地址响应
 *
 * 客户端拿到地址后直接 PUT 分片内容到存储服务，不经过应用转发。
 */
export class StorageChunkPartUrlResDto {
  @ApiProperty({ description: '分片上传预签名地址' })
  url!: string

  @ApiProperty({ description: '地址有效期（秒）', type: Number })
  expiresIn!: number
}

/**
 * 分片上传会话 ID 路径参数
 */
export class StorageChunkIdReqDto {
  @ApiProperty({ description: '上传会话 ID' })
  @IsUUID('7', { message: '上传会话 ID 格式不正确' })
  uploadId!: string
}
