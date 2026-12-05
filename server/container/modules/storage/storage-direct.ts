/**
 * 小文件直传服务：下发预签名 PUT 地址，完成后校验对象并登记文件记录。
 */
import type { AppConfigService } from '~server/container/infra/config'
import type { RedisClient } from '~server/container/infra/redis'
import type { RequestContext } from '~server/container/modules/auth/request-context'
import type { StorageDirectInitReqDto, StorageDirectSessionResDto } from '~shared/dtos'
import type { IStorageBizEnum, IStorageVisibilityEnum } from '~shared/enums'
import type { StorageFileService } from './storage-file'
import { HTTPError } from 'nitro/h3'
import { buildStorageKey } from '~server/constants'
import { Component } from '~server/container/component'
import { deleteObjects, presignPutObject, statObject } from '~server/lib/s3'
import { generateId } from '~shared/utils'
import { detectUploadContentType, readObjectHead, resolveUploadContentType } from './storage-content'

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

/** 小文件直传：下发预签名地址、完成后校验并登记 */
export class DirectUploadService extends Component<{
  config: AppConfigService
  redis: RedisClient
  requestContext: RequestContext
  storageFile: StorageFileService
}> {
  static override readonly key = 'directUpload'
  static override readonly order = 220

  /** 初始化直传：命中秒传直接返回已有文件，否则下发预签名 PUT 地址 */
  async init(dto: StorageDirectInitReqDto): Promise<StorageDirectSessionResDto> {
    const ownerId = this.deps.requestContext.requireCurrentUser().id

    // 秒传：同用户上传过相同内容时直接返回已有文件
    if (dto.hash && !dto.compress) {
      const reused = await this.deps.storageFile.findReusableFile({
        hash: dto.hash,
        size: dto.size,
        visibility: dto.visibility,
        biz: dto.biz,
        ownerId,
      })

      if (reused) {
        return {
          instant: true,
          file: this.deps.storageFile.toUploadResult(reused),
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
    const presigned = await presignPutObject(key, contentType, UPLOAD_URL_EXPIRES_IN)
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

    await this.deps.redis.client
      .multi()
      .hset(this.#sessionKey(uploadId), this.#toHash(session))
      .expire(this.#sessionKey(uploadId), SESSION_TTL_SECONDS)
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
    const session = await this.#assertOwnedSession(uploadId)
    let key = session.key
    let contentType = session.contentType
    let size = session.size

    try {
      const info = await statObject(session.key).catch(() => {
        throw new HTTPError({
          status: 400,
          message: '文件尚未上传或上传地址已过期',
        })
      })

      if (info.size !== session.size) {
        throw new HTTPError({
          status: 400,
          message: `文件大小不一致，期望 ${session.size} 字节，实际 ${info.size} 字节`,
        })
      }

      const detected = detectUploadContentType(await readObjectHead(session.key))

      if (!detected) {
        throw new HTTPError({
          status: 400,
          message: '不支持的文件类型',
        })
      }

      if (session.contentType !== 'application/octet-stream' && detected !== session.contentType) {
        throw new HTTPError({
          status: 400,
          message: '文件类型与上传声明不一致',
        })
      }

      contentType = detected

      if (session.compress) {
        const compressed = await this.deps.storageFile.compressImage(
          { key: session.key, contentType: detected, size: session.size },
          session.visibility,
          session.biz,
        )

        key = compressed.key
        contentType = compressed.contentType
        size = compressed.size
      }

      const result = await this.deps.storageFile.registerUpload({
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

      await this.#clearSession(session)

      return result
    }
    catch (error) {
      await deleteObjects(key).catch(() => {})

      if (key !== session.key) {
        await deleteObjects(session.key).catch(() => {})
      }

      await this.#clearSession(session)
      throw error
    }
  }

  /** 取消直传：删除可能已写入的对象并清理会话 */
  async abort(uploadId: string) {
    const session = await this.#assertOwnedSession(uploadId)

    await deleteObjects(session.key).catch(() => {})
    await this.#clearSession(session)
  }

  #keyPrefix(): string {
    return [this.deps.config.value.appName, 'upload', 'direct'].join(':')
  }

  #sessionKey(uploadId: string): string {
    return `${this.#keyPrefix()}:${uploadId}`
  }

  /** 读取会话并校验归属，避免凭 uploadId 操作他人上传 */
  async #assertOwnedSession(uploadId: string): Promise<DirectSession> {
    const hash = await this.deps.redis.client.hgetall(this.#sessionKey(uploadId))

    if (!hash || Object.keys(hash).length === 0) {
      throw new HTTPError({
        status: 400,
        message: '上传会话不存在或已过期',
      })
    }

    if (hash.ownerId !== this.deps.requestContext.requireCurrentUser().id) {
      throw new HTTPError({
        status: 400,
        message: '无权操作该上传会话',
      })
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
  #toHash(session: DirectSession) {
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

  async #clearSession(session: DirectSession) {
    await this.deps.redis.client.del(this.#sessionKey(session.uploadId))
  }
}
