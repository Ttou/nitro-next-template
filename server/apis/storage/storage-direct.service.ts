/**
 * 小文件直传服务：下发预签名 PUT 地址，完成后校验对象并登记文件记录。
 */
import type { Redis } from 'ioredis'
import type { StorageDirectInitReqDto, StorageDirectSessionResDto } from '~shared/dtos'
import type { IStorageBizEnum, IStorageVisibilityEnum } from '~shared/enums'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectRedis } from '~nestjs-modules/redis'
import { s3Disk, sharedConfig } from '~server/config'
import { buildStorageKey } from '~server/constants'
import { ContextService } from '~server/modules/context'
import { generateId } from '~shared/utils'
import { S3MultipartClient } from './s3-multipart.client'
import { detectUploadContentType, readObjectHead, resolveUploadContentType } from './storage-content.util'
import { StorageService } from './storage.service'

/** 会话有效期（秒） */
const SESSION_TTL_SECONDS = 60 * 60

/** 预签名地址有效期（秒） */
const UPLOAD_URL_EXPIRES_IN = 15 * 60

interface DirectSession {
  uploadId: string
  ownerId: string
  fileName: string
  size: number
  key: string
  contentType: string
  visibility: IStorageVisibilityEnum
  biz: IStorageBizEnum
  /** 文件内容 SHA-256，压缩上传时不记录 */
  hash?: string
  /** 完成直传后是否压缩图片 */
  compress: boolean
}

/**
 * 小文件直传
 *
 * 客户端凭预签名地址把整个文件直接 PUT 到 S3，服务端只负责登记与可选的图片压缩。
 */
@Injectable()
export class StorageDirectService {
  /** 首次访问时才读取 Nacos 配置，避免字段初始化早于配置模块加载 */
  private get keyPrefix() {
    return [sharedConfig.appName, 'upload', 'direct'].join(':')
  }

  constructor(
    @InjectRedis() private redis: Redis,
    private contextService: ContextService,
    private storageService: StorageService,
    private s3MultipartClient: S3MultipartClient,
  ) {}

  /** 初始化直传：命中秒传直接返回已有文件，否则下发预签名 PUT 地址 */
  async init(dto: StorageDirectInitReqDto): Promise<StorageDirectSessionResDto> {
    const ownerId = this.contextService.getCurrentUser().id

    // 秒传：同用户上传过相同内容时直接返回已有文件
    if (dto.hash && !dto.compress) {
      const reused = await this.storageService.findReusableFile({
        hash: dto.hash,
        size: dto.size,
        visibility: dto.visibility,
        biz: dto.biz,
        ownerId,
      })

      if (reused) {
        return {
          instant: true,
          file: this.storageService.toUploadResult(reused),
          uploadId: null,
          url: null,
          headers: null,
          expiresIn: null,
        }
      }
    }

    const uploadId = generateId()
    const { contentType, extension } = resolveUploadContentType(dto.contentType)
    const key = buildStorageKey(dto.visibility, dto.biz, generateId(), extension)
    const presigned = await this.s3MultipartClient.presignPutObject(key, contentType, UPLOAD_URL_EXPIRES_IN)
    const session: DirectSession = {
      uploadId,
      ownerId,
      fileName: dto.fileName,
      size: dto.size,
      key,
      contentType,
      visibility: dto.visibility,
      biz: dto.biz,
      hash: dto.hash,
      compress: dto.compress,
    }

    await this.redis.multi()
      .hset(this.sessionKey(uploadId), this.toHash(session))
      .expire(this.sessionKey(uploadId), SESSION_TTL_SECONDS)
      .exec()

    return {
      instant: false,
      file: null,
      uploadId,
      url: presigned.url,
      headers: presigned.headers,
      expiresIn: UPLOAD_URL_EXPIRES_IN,
    }
  }

  /** 完成直传：校验对象大小与文件头，按需压缩后登记文件记录 */
  async complete(uploadId: string) {
    const session = await this.assertOwnedSession(uploadId)
    let key = session.key
    let contentType = session.contentType
    let size = session.size

    try {
      const info = await s3Disk.stat(session.key).catch(() => {
        throw new BadRequestException('文件尚未上传或上传地址已过期')
      })

      if (info.size !== session.size) {
        throw new BadRequestException(`文件大小不一致，期望 ${session.size} 字节，实际 ${info.size} 字节`)
      }

      const detected = detectUploadContentType(await readObjectHead(session.key))

      if (!detected) {
        throw new BadRequestException('不支持的文件类型')
      }

      if (session.contentType !== 'application/octet-stream' && detected !== session.contentType) {
        throw new BadRequestException('文件类型与上传声明不一致')
      }

      contentType = detected

      if (session.compress) {
        const compressed = await this.storageService.compressImage(
          { key: session.key, contentType: detected, size: session.size },
          session.visibility,
          session.biz,
        )

        key = compressed.key
        contentType = compressed.contentType
        size = compressed.size
      }

      const result = await this.storageService.registerUpload({
        key,
        originalName: session.fileName,
        contentType,
        size,
        visibility: session.visibility,
        biz: session.biz,
        // 压缩后的对象内容与客户端哈希不一致，不参与秒传
        hash: session.compress
          ? null
          : session.hash,
      })

      await this.clearSession(session)

      return result
    }
    catch (error) {
      await s3Disk.delete(key).catch(() => {})

      if (key !== session.key) {
        await s3Disk.delete(session.key).catch(() => {})
      }

      await this.clearSession(session)
      throw error
    }
  }

  /** 取消直传：删除可能已写入的对象并清理会话 */
  async abort(uploadId: string) {
    const session = await this.assertOwnedSession(uploadId)

    await s3Disk.delete(session.key).catch(() => {})
    await this.clearSession(session)
  }

  /** 读取会话并校验归属，避免凭 uploadId 操作他人上传 */
  private async assertOwnedSession(uploadId: string) {
    const hash = await this.redis.hgetall(this.sessionKey(uploadId))

    if (!hash || Object.keys(hash).length === 0) {
      throw new BadRequestException('上传会话不存在或已过期')
    }

    if (hash.ownerId !== this.contextService.getCurrentUser().id) {
      throw new BadRequestException('无权操作该上传会话')
    }

    return {
      uploadId: hash.uploadId!,
      ownerId: hash.ownerId!,
      fileName: hash.fileName!,
      size: Number(hash.size),
      key: hash.key!,
      contentType: hash.contentType!,
      visibility: hash.visibility! as IStorageVisibilityEnum,
      biz: hash.biz! as IStorageBizEnum,
      hash: hash.hash || undefined,
      compress: hash.compress === '1',
    }
  }

  /** 序列化为 Redis hash 字段，数值与布尔统一转字符串 */
  private toHash(session: DirectSession) {
    return {
      uploadId: session.uploadId,
      ownerId: session.ownerId,
      fileName: session.fileName,
      size: String(session.size),
      key: session.key,
      contentType: session.contentType,
      visibility: session.visibility,
      biz: session.biz,
      hash: session.hash ?? '',
      compress: session.compress
        ? '1'
        : '0',
    }
  }

  private async clearSession(session: DirectSession) {
    await this.redis.del(this.sessionKey(session.uploadId))
  }

  private sessionKey(uploadId: string) {
    return `${this.keyPrefix}:${uploadId}`
  }
}
