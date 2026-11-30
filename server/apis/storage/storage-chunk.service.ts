import type { Redis } from 'ioredis'
import type { StorageChunkInitReqDto, StorageChunkSessionResDto } from '~shared/dtos'
import type { IStorageBizEnum, IStorageVisibilityEnum } from '~shared/enums'
import { Buffer } from 'node:buffer'
import { InjectRedis } from '@nestjs-modules/ioredis'
import { BadRequestException, Injectable } from '@nestjs/common'
import { detectContentType } from '@nestjs/storage'
import { s3Disk, sharedConfig } from '~server/configs'
import { ALLOWED_UPLOAD_CONTENT_TYPES, buildStorageKey } from '~server/constants'
import { ContextService } from '~server/modules/context'
import { generateId } from '~shared/utils'
import { S3MultipartClient } from './s3-multipart.client'
import { StorageService } from './storage.service'

/** 上传会话有效期（秒） */
const SESSION_TTL_SECONDS = 24 * 60 * 60

/** 分片预签名地址有效期（秒） */
const PART_URL_EXPIRES_IN = 15 * 60

/** 内容类型对应的对象后缀 */
const EXTENSION_BY_CONTENT_TYPE: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'image/heic': '.heic',
  'application/pdf': '.pdf',
  'application/zip': '.zip',
}

/** 声明为 zip 容器的 Office 文档，实际类型在合并后按文件头校验 */
const ZIP_CONTAINER_CONTENT_TYPES = new Set([
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
])

interface ChunkSession {
  uploadId: string
  ownerId: string
  fingerprint: string
  fileName: string
  size: number
  chunkSize: number
  totalChunks: number
  visibility: IStorageVisibilityEnum
  biz: IStorageBizEnum
  /** 对象键与元数据在初始化时确定，分片由客户端直传 */
  key: string
  contentType: string
  s3UploadId: string
}

/**
 * 分片上传
 *
 * 客户端凭服务端下发的预签名地址，把分片直接 PUT 到 S3 兼容存储；
 * 服务端只负责创建 / 合并 / 中止分片上传，分片内容不再经过应用转发。
 */
@Injectable()
export class StorageChunkService {
  private readonly keyPrefix = [sharedConfig.appName ?? 'app', 'upload'].join(':')

  constructor(
    @InjectRedis() private redis: Redis,
    private contextService: ContextService,
    private storageService: StorageService,
    private s3MultipartClient: S3MultipartClient,
  ) {}

  async init(dto: StorageChunkInitReqDto): Promise<StorageChunkSessionResDto> {
    const ownerId = this.contextService.getCurrentUser().id
    const fingerprintKey = this.fingerprintKey(ownerId, dto.fingerprint)
    const existingId = await this.redis.get(fingerprintKey)
    const existing = existingId
      ? await this.getSession(existingId)
      : undefined

    // 断点续传：会话仍有效时直接复用，并从存储侧同步已上传分片
    if (existing && existing.ownerId === ownerId && existing.size === dto.size) {
      try {
        const parts = await this.s3MultipartClient.listParts(existing.key, existing.s3UploadId)

        return await this.buildSessionResult(existing, parts)
      }
      catch {
        // 分片上传在存储侧已失效（如被清理），重新创建后从头开始
        existing.s3UploadId = await this.s3MultipartClient.createMultipart(existing.key, existing.contentType)
        await this.redis.hset(this.sessionKey(existing.uploadId), 's3UploadId', existing.s3UploadId)

        return await this.buildSessionResult(existing, [])
      }
    }

    // 指纹相同但文件大小变化，或旧会话不可复用：先中止旧的存储侧任务
    if (existing) {
      await this.abortSession(existing)
    }

    const totalChunks = Math.ceil(dto.size / dto.chunkSize)
    const uploadId = generateId()
    const { contentType, extension } = this.resolveContentType(dto.contentType)
    const key = buildStorageKey(dto.visibility, dto.biz, generateId(), extension)
    const s3UploadId = await this.s3MultipartClient.createMultipart(key, contentType)
    const session: ChunkSession = {
      uploadId,
      ownerId,
      fingerprint: dto.fingerprint,
      fileName: dto.fileName,
      size: dto.size,
      chunkSize: dto.chunkSize,
      totalChunks,
      visibility: dto.visibility,
      biz: dto.biz,
      key,
      contentType,
      s3UploadId,
    }

    await this.redis.multi()
      .hset(this.sessionKey(uploadId), this.toHash(session))
      .expire(this.sessionKey(uploadId), SESSION_TTL_SECONDS)
      .set(fingerprintKey, uploadId, 'EX', SESSION_TTL_SECONDS)
      .exec()

    return await this.buildSessionResult(session, [])
  }

  /**
   * 分片预签名上传地址
   *
   * 每次只签一个分片，避免一次生成上百个地址且受有效期限制。
   */
  async getPartUrl(uploadId: string, index: number) {
    const session = await this.assertOwnedSession(uploadId)

    if (index >= session.totalChunks) {
      throw new BadRequestException('分片序号超出范围')
    }

    const url = await this.s3MultipartClient.presignPartUrl(
      session.key,
      session.s3UploadId,
      index + 1,
      PART_URL_EXPIRES_IN,
    )

    return {
      url,
      expiresIn: PART_URL_EXPIRES_IN,
    }
  }

  async complete(uploadId: string) {
    const session = await this.assertOwnedSession(uploadId)
    const parts = await this.s3MultipartClient
      .listParts(session.key, session.s3UploadId)
      .catch(() => {
        throw new BadRequestException('上传会话已失效，请重新上传')
      })

    if (parts.length !== session.totalChunks) {
      throw new BadRequestException(`分片不完整，已上传 ${parts.length}/${session.totalChunks}`)
    }

    for (const [index, part] of parts.entries()) {
      if (part.partNumber !== index + 1) {
        throw new BadRequestException(`分片不完整，缺少第 ${index + 1} 个分片`)
      }

      const expectedSize = this.expectedChunkSize(session, index)

      if (part.size !== expectedSize) {
        throw new BadRequestException(`第 ${index + 1} 个分片大小不正确，期望 ${expectedSize} 字节`)
      }
    }

    try {
      await this.s3MultipartClient.completeMultipart(session.key, session.s3UploadId, parts)

      const head = await this.readHead(session.key)
      const detected = this.detectUploadContentType(head)

      if (!detected) {
        throw new BadRequestException('不支持的文件类型')
      }

      // 声明了具体类型时，以文件头为准做一次一致性校验
      if (session.contentType !== 'application/octet-stream' && detected !== session.contentType) {
        throw new BadRequestException('文件类型与上传声明不一致')
      }

      const result = await this.storageService.registerUpload({
        key: session.key,
        originalName: session.fileName,
        contentType: detected,
        size: session.size,
        visibility: session.visibility,
        biz: session.biz,
      })

      await this.clearSession(session)

      return result
    }
    catch (error) {
      await this.s3MultipartClient.abortMultipart(session.key, session.s3UploadId)
      await s3Disk.delete(session.key).catch(() => {})
      await this.clearSession(session)
      throw error
    }
  }

  async abort(uploadId: string) {
    const session = await this.assertOwnedSession(uploadId)

    await this.abortSession(session)
  }

  private resolveContentType(declared?: string) {
    const contentType = declared?.trim().toLowerCase()

    if (contentType && (ALLOWED_UPLOAD_CONTENT_TYPES as readonly string[]).includes(contentType)) {
      return {
        contentType,
        extension: EXTENSION_BY_CONTENT_TYPE[contentType] ?? '',
      }
    }

    if (contentType && ZIP_CONTAINER_CONTENT_TYPES.has(contentType)) {
      return {
        contentType: 'application/zip',
        extension: '.zip',
      }
    }

    return {
      contentType: 'application/octet-stream',
      extension: '',
    }
  }

  private async readHead(key: string) {
    const { body } = await s3Disk.get(key, {
      range: { start: 0, end: 63 },
    })
    const chunks: Buffer[] = []

    try {
      for await (const chunk of body) {
        chunks.push(Buffer.from(chunk))

        if (chunks.reduce((size, item) => size + item.length, 0) >= 64) {
          break
        }
      }
    }
    finally {
      body.destroy()
    }

    return Buffer.concat(chunks)
  }

  private detectUploadContentType(bytes: Uint8Array) {
    const detected = detectContentType(bytes.subarray(0, 64))

    if (detected && (ALLOWED_UPLOAD_CONTENT_TYPES as readonly string[]).includes(detected)) {
      return detected
    }

    // zip 容器（含 docx/xlsx）没有独立魔数，按现有单文件上传的约定统一识别为 zip
    if (bytes[0] === 0x50 && bytes[1] === 0x4B && bytes[2] === 0x03 && bytes[3] === 0x04) {
      return 'application/zip'
    }

    return undefined
  }

  private expectedChunkSize(session: ChunkSession, index: number) {
    return index === session.totalChunks - 1
      ? session.size - session.chunkSize * index
      : session.chunkSize
  }

  private async buildSessionResult(
    session: ChunkSession,
    parts: { partNumber: number, size: number }[],
  ): Promise<StorageChunkSessionResDto> {
    const uploadedChunks = parts
      .map(part => part.partNumber - 1)
      .filter(index => index >= 0 && index < session.totalChunks)
      .sort((a, b) => a - b)

    return {
      uploadId: session.uploadId,
      chunkSize: session.chunkSize,
      totalChunks: session.totalChunks,
      uploadedChunks,
      uploadedSize: parts.reduce((size, part) => size + part.size, 0),
    }
  }

  private async assertOwnedSession(uploadId: string) {
    const session = await this.getSession(uploadId)

    if (!session) {
      throw new BadRequestException('上传会话不存在或已过期')
    }

    if (session.ownerId !== this.contextService.getCurrentUser().id) {
      throw new BadRequestException('无权操作该上传会话')
    }

    return session
  }

  private async getSession(uploadId: string): Promise<ChunkSession | undefined> {
    const hash = await this.redis.hgetall(this.sessionKey(uploadId))

    if (!hash || Object.keys(hash).length === 0) {
      return undefined
    }

    return {
      uploadId: hash.uploadId!,
      ownerId: hash.ownerId!,
      fingerprint: hash.fingerprint!,
      fileName: hash.fileName!,
      size: Number(hash.size),
      chunkSize: Number(hash.chunkSize),
      totalChunks: Number(hash.totalChunks),
      visibility: hash.visibility! as IStorageVisibilityEnum,
      biz: hash.biz! as IStorageBizEnum,
      key: hash.key!,
      contentType: hash.contentType!,
      s3UploadId: hash.s3UploadId!,
    }
  }

  private toHash(session: ChunkSession) {
    return {
      uploadId: session.uploadId,
      ownerId: session.ownerId,
      fingerprint: session.fingerprint,
      fileName: session.fileName,
      size: String(session.size),
      chunkSize: String(session.chunkSize),
      totalChunks: String(session.totalChunks),
      visibility: session.visibility,
      biz: session.biz,
      key: session.key,
      contentType: session.contentType,
      s3UploadId: session.s3UploadId,
    }
  }

  private async abortSession(session: ChunkSession) {
    await this.s3MultipartClient.abortMultipart(session.key, session.s3UploadId)
    await this.clearSession(session)
  }

  private async clearSession(session: ChunkSession) {
    await this.redis.del(
      this.sessionKey(session.uploadId),
      this.fingerprintKey(session.ownerId, session.fingerprint),
    )
  }

  private sessionKey(uploadId: string) {
    return `${this.keyPrefix}:${uploadId}`
  }

  private fingerprintKey(ownerId: string, fingerprint: string) {
    return `${this.keyPrefix}:fp:${ownerId}:${fingerprint}`
  }
}
