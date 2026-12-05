/**
 * 小文件直传服务：下发预签名 PUT 地址，完成后校验对象并登记文件记录。
 */
import type { RequestContext } from '~server/modules/auth/request-context'
import type { IStorageDirectInitReqDto, IStorageDirectSessionResDto } from '~shared/dtos'
import type { IStorageBizEnumValue, IStorageVisibilityEnumValue } from '~shared/enums'
import type { StorageFileService } from './storage-file'
import { HTTPError } from 'nitro/h3'
import { Component } from '~server/container/component'
import { resolve } from '~server/container/registry'
import { CacheService } from '~server/core/cache'
import { buildStorageKey } from '~server/core/constants'
import { detectUploadContentType, readObjectHead, resolveUploadContentType } from '~server/lib/file-signature'
import { deleteObjects, presignPutObject, statObject } from '~server/lib/s3'
import { generateId } from '~shared/utils'

/** 会话有效期（秒） */
const SESSION_TTL_SECONDS = 60 * 60

/** 预签名地址有效期（秒） */
const UPLOAD_URL_EXPIRES_IN = 15 * 60

/** 直传会话的键命名空间，完整键为 `${appName}:upload:direct:{uploadId}` */
const DIRECT_NAMESPACE = 'upload:direct'

interface IDirectSession {
  uploadId: string
  ownerId: string
  fileName: string
  size: number
  key: string
  contentType: string
  visibility: IStorageVisibilityEnumValue
  biz: IStorageBizEnumValue
  /** 文件内容 SHA-256，压缩上传时不记录 */
  hash?: string
  /** 完成直传后是否压缩图片 */
  compress: boolean
}

/** 小文件直传：下发预签名地址、完成后校验并登记 */
export class DirectUploadService extends Component<{
  requestContext: RequestContext
  storageFile: StorageFileService
}> {
  static override readonly key = 'directUpload'
  static override readonly order = 220

  /** 缓存组件 order 280 晚于本组件（220），只能在请求期解析 */
  #cache(): CacheService {
    return resolve(CacheService)
  }

  /** 初始化直传：命中秒传直接返回已有文件，否则下发预签名 PUT 地址 */
  async initSession(dto: IStorageDirectInitReqDto): Promise<IStorageDirectSessionResDto> {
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
    const session: IDirectSession = {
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

    await this.#cache().hset(uploadId, this.#toHash(session), SESSION_TTL_SECONDS, { namespace: DIRECT_NAMESPACE })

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
  async completeUpload(uploadId: string) {
    const session = await this.#assertOwnedSession(uploadId)

    // 认领会话：并发 complete 只有先删掉会话的一方继续，其余立即失败。
    // 否则失败方会在 catch 里删掉成功方刚登记的对象，DB 记录变成悬挂记录。
    await this.#claimSession(session)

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
  async abortUpload(uploadId: string) {
    const session = await this.#assertOwnedSession(uploadId)

    // 与 complete 互斥：会话已被对方认领时不能再删对象，否则会删掉刚登记的文件
    await this.#claimSession(session)

    await deleteObjects(session.key).catch(() => {})
    await this.#clearSession(session)
  }

  /** 原子认领会话：并发 complete / abort 只有先删掉会话的一方继续 */
  async #claimSession(session: IDirectSession) {
    if (await this.#cache().claim(session.uploadId, { namespace: DIRECT_NAMESPACE })) {
      return
    }

    throw new HTTPError({
      status: 409,
      message: '上传会话正在处理或已完成',
    })
  }

  /** 读取会话并校验归属，避免凭 uploadId 操作他人上传 */
  async #assertOwnedSession(uploadId: string): Promise<IDirectSession> {
    const sessionFields = await this.#cache().hgetAll(uploadId, { namespace: DIRECT_NAMESPACE })

    if (!sessionFields) {
      throw new HTTPError({
        status: 400,
        message: '上传会话不存在或已过期',
      })
    }

    if (sessionFields.ownerId !== this.deps.requestContext.requireCurrentUser().id) {
      throw new HTTPError({
        status: 400,
        message: '无权操作该上传会话',
      })
    }

    return {
      uploadId: sessionFields.uploadId!,
      ownerId: sessionFields.ownerId!,
      fileName: sessionFields.fileName!,
      size: Number(sessionFields.size),
      key: sessionFields.key!,
      contentType: sessionFields.contentType!,
      visibility: sessionFields.visibility! as IStorageVisibilityEnumValue,
      biz: sessionFields.biz! as IStorageBizEnumValue,
      hash: sessionFields.hash || undefined,
      compress: sessionFields.compress === '1',
    }
  }

  /** 序列化为 Redis hash 字段，数值与布尔统一转字符串 */
  #toHash(session: IDirectSession) {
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

  async #clearSession(session: IDirectSession) {
    await this.#cache().delete([session.uploadId], { namespace: DIRECT_NAMESPACE })
  }
}
