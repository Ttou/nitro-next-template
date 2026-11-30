import type { Redis } from 'ioredis'
import type { StorageChunkInitReqDto, StorageChunkSessionResDto } from '~shared/dtos'
import type { IStorageBizEnum, IStorageVisibilityEnum } from '~shared/enums'
import { InjectRedis } from '@nestjs-modules/ioredis'
import { BadRequestException, Injectable } from '@nestjs/common'
import { detectContentType } from '@nestjs/storage'
import { s3Disk, sharedConfig } from '~server/configs'
import { ALLOWED_UPLOAD_CONTENT_TYPES, buildChunkTempKey, buildStorageKey } from '~server/constants'
import { ContextService } from '~server/context'
import { generateId } from '~shared/utils'
import { StorageService } from './storage.service'

/** 上传会话有效期（秒） */
const SESSION_TTL_SECONDS = 24 * 60 * 60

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
}

/**
 * 分片上传
 *
 * 分片对象写入 `tmp/chunks/{uploadId}/{index}`，会话与已上传分片索引存 Redis；
 * 合并时按序流式读取分片写入最终对象，避免把整个文件读入内存。
 */
@Injectable()
export class StorageChunkService {
  private readonly keyPrefix = [sharedConfig.appName ?? 'app', 'upload'].join(':')

  constructor(
    @InjectRedis() private redis: Redis,
    private contextService: ContextService,
    private storageService: StorageService,
  ) {}

  async init(dto: StorageChunkInitReqDto): Promise<StorageChunkSessionResDto> {
    const ownerId = this.contextService.getCurrentUser().id
    const fingerprintKey = this.fingerprintKey(ownerId, dto.fingerprint)
    const existingId = await this.redis.get(fingerprintKey)
    const existing = existingId
      ? await this.getSession(existingId)
      : undefined

    if (existing && existing.ownerId === ownerId && existing.size === dto.size) {
      return await this.buildSessionResult(existing)
    }

    const totalChunks = Math.ceil(dto.size / dto.chunkSize)
    const uploadId = generateId()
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
    }

    await this.redis.multi()
      .hset(this.sessionKey(uploadId), this.toHash(session))
      .expire(this.sessionKey(uploadId), SESSION_TTL_SECONDS)
      .set(fingerprintKey, uploadId, 'EX', SESSION_TTL_SECONDS)
      .exec()

    return await this.buildSessionResult(session)
  }

  async uploadPart(uploadId: string, index: number, buffer: Uint8Array) {
    const session = await this.assertOwnedSession(uploadId)

    if (index >= session.totalChunks) {
      throw new BadRequestException('分片序号超出范围')
    }

    const expectedSize = this.expectedChunkSize(session, index)

    if (buffer.length !== expectedSize) {
      throw new BadRequestException(`分片大小不正确，期望 ${expectedSize} 字节`)
    }

    await s3Disk.put(buildChunkTempKey(uploadId, index), buffer, {
      contentType: 'application/octet-stream',
    })

    await this.redis.multi()
      .sadd(this.partsKey(uploadId), String(index))
      .expire(this.partsKey(uploadId), SESSION_TTL_SECONDS)
      .expire(this.sessionKey(uploadId), SESSION_TTL_SECONDS)
      .exec()
  }

  async complete(uploadId: string) {
    const session = await this.assertOwnedSession(uploadId)
    const uploaded = await this.getUploadedIndexes(uploadId)

    if (uploaded.length !== session.totalChunks) {
      throw new BadRequestException(`分片不完整，已上传 ${uploaded.length}/${session.totalChunks}`)
    }

    const firstPart = await s3Disk.getBuffer(buildChunkTempKey(uploadId, 0))
    const contentType = this.detectContentType(firstPart)

    if (!contentType) {
      await this.cleanup(session)
      throw new BadRequestException('不支持的文件类型')
    }

    const extension = EXTENSION_BY_CONTENT_TYPE[contentType] ?? ''
    const key = buildStorageKey(session.visibility, session.biz, generateId(), extension)
    const partKeys = Array.from({ length: session.totalChunks }, (_, index) => buildChunkTempKey(uploadId, index))

    await s3Disk.put(key, this.readParts(partKeys), {
      contentType,
      contentLength: session.size,
    })

    const result = await this.storageService.registerUpload({
      key,
      originalName: session.fileName,
      contentType,
      size: session.size,
      visibility: session.visibility,
      biz: session.biz,
    })

    await this.cleanup(session)

    return result
  }

  async abort(uploadId: string) {
    const session = await this.assertOwnedSession(uploadId)

    await this.cleanup(session)
  }

  private async* readParts(partKeys: string[]) {
    for (const key of partKeys) {
      const { body } = await s3Disk.get(key)

      for await (const chunk of body) {
        yield chunk
      }
    }
  }

  private detectContentType(bytes: Uint8Array) {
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

  private async buildSessionResult(session: ChunkSession): Promise<StorageChunkSessionResDto> {
    const uploadedChunks = await this.getUploadedIndexes(session.uploadId)
    const uploadedSize = uploadedChunks.reduce(
      (total, index) => total + this.expectedChunkSize(session, index),
      0,
    )

    return {
      uploadId: session.uploadId,
      chunkSize: session.chunkSize,
      totalChunks: session.totalChunks,
      uploadedChunks,
      uploadedSize,
    }
  }

  private async getUploadedIndexes(uploadId: string) {
    const indexes = await this.redis.smembers(this.partsKey(uploadId))
    return indexes.map(Number).sort((a, b) => a - b)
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
    }
  }

  private async cleanup(session: ChunkSession) {
    const indexes = await this.getUploadedIndexes(session.uploadId)

    if (indexes.length > 0) {
      await s3Disk.delete(indexes.map(index => buildChunkTempKey(session.uploadId, index))).catch(() => {})
    }

    await this.redis.del(
      this.sessionKey(session.uploadId),
      this.partsKey(session.uploadId),
      this.fingerprintKey(session.ownerId, session.fingerprint),
    )
  }

  private sessionKey(uploadId: string) {
    return `${this.keyPrefix}:${uploadId}`
  }

  private partsKey(uploadId: string) {
    return `${this.sessionKey(uploadId)}:parts`
  }

  private fingerprintKey(ownerId: string, fingerprint: string) {
    return `${this.keyPrefix}:fp:${ownerId}:${fingerprint}`
  }
}
