/**
 * 分片上传服务：创建、续传、合并与中止分片任务，分片内容由客户端直传存储。
 */
import type { RequestContext } from '~server/modules/auth/request-context'
import type { IStorageChunkInitReqDto, IStorageChunkSessionResDto } from '~shared/dtos'
import type { IStorageBizEnumValue, IStorageVisibilityEnumValue } from '~shared/enums'
import type { StorageFileService } from './storage-file'
import { HTTPError } from 'nitro/h3'
import { Component } from '~server/container/component'
import { resolve } from '~server/container/registry'
import { CacheService } from '~server/core/cache'
import { buildStorageKey } from '~server/core/constants'
import { detectUploadContentType, readObjectHead, resolveUploadContentType } from '~server/lib/file-signature'
import { abortMultipart, completeMultipart, createMultipart, deleteObjects, listMultipartParts, presignUploadPart } from '~server/lib/s3'
import { generateId } from '~shared/utils'

/** 上传会话有效期（秒） */
const SESSION_TTL_SECONDS = 24 * 60 * 60

/** 分片预签名地址有效期（秒） */
const PART_URL_EXPIRES_IN = 15 * 60

/** 会话与指纹映射的键命名空间，完整键为 `${appName}:upload:{uploadId}` */
const UPLOAD_NAMESPACE = 'upload'

interface IChunkSession {
  uploadId: string
  ownerId: string
  fingerprint: string
  fileName: string
  size: number
  chunkSize: number
  totalChunks: number
  visibility: IStorageVisibilityEnumValue
  biz: IStorageBizEnumValue
  /** 对象键与元数据在初始化时确定，分片由客户端直传 */
  key: string
  contentType: string
  s3UploadId: string
  /** 文件内容 SHA-256，用于秒传 */
  hash?: string
}

/** 分片上传：创建、续传、合并与中止 */
export class ChunkUploadService extends Component<{
  requestContext: RequestContext
  storageFile: StorageFileService
}> {
  static override readonly key = 'chunkUpload'
  static override readonly order = 210

  /** 缓存组件 order 280 晚于本组件（210），只能在请求期解析 */
  #cache(): CacheService {
    return resolve(CacheService)
  }

  /**
   * 初始化分片上传
   *
   * 内容命中秒传时直接复用已有文件；同指纹会话仍有效时续传并同步已上传分片，
   * 否则中止旧会话后新建上传任务。
   */
  async initSession(dto: IStorageChunkInitReqDto): Promise<IStorageChunkSessionResDto> {
    const ownerId = this.deps.requestContext.requireCurrentUser().id
    const cache = this.#cache()
    const options = { namespace: UPLOAD_NAMESPACE }
    const fpKey = this.#fingerprintKey(ownerId, dto.fingerprint)
    const existingId = await cache.get<string>(fpKey, options)
    const existing = existingId
      ? await this.#getSession(existingId)
      : undefined

    // 秒传：同一用户已上传过相同内容的文件，直接复用已有记录
    if (dto.hash) {
      const reused = await this.deps.storageFile.findReusableFile({
        hash: dto.hash,
        size: dto.size,
        visibility: dto.visibility,
        biz: dto.biz,
        ownerId,
      })

      if (reused) {
        if (existing) {
          await this.#abortSession(existing)
        }

        return {
          uploadId: '',
          chunkSize: dto.chunkSize,
          totalChunks: 0,
          uploadedChunks: [],
          uploadedSize: 0,
          instant: true,
          file: this.deps.storageFile.toUploadResult(reused),
        }
      }
    }

    // 断点续传：会话仍有效时直接复用，并从存储侧同步已上传分片
    if (existing && existing.ownerId === ownerId && existing.size === dto.size) {
      try {
        const parts = await listMultipartParts(existing.key, existing.s3UploadId)

        return this.#buildSessionResult(existing, parts)
      }
      catch {
        // 分片上传在存储侧已失效（如被清理），重新创建后从头开始
        existing.s3UploadId = await createMultipart(existing.key, existing.contentType)
        await cache.hset(existing.uploadId, { s3UploadId: existing.s3UploadId }, undefined, options)

        return this.#buildSessionResult(existing, [])
      }
    }

    // 指纹相同但文件大小变化，或旧会话不可复用：先中止旧的存储侧任务
    if (existing) {
      await this.#abortSession(existing)
    }

    const totalChunks = Math.ceil(dto.size / dto.chunkSize)
    const uploadId = generateId()
    const { contentType, extension } = resolveUploadContentType(dto.contentType)
    const key = buildStorageKey(dto.visibility, dto.biz, generateId(), extension)
    const s3UploadId = await createMultipart(key, contentType)
    const session: IChunkSession = {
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
      hash: dto.hash,
    }

    // 会话与指纹映射分两步写：中途失败只会导致「有会话无指纹」，下次按新会话处理，不会误删数据
    await cache.hset(uploadId, this.#toHash(session), SESSION_TTL_SECONDS, options)
    await cache.set(fpKey, uploadId, SESSION_TTL_SECONDS, options)

    return this.#buildSessionResult(session, [])
  }

  /**
   * 分片预签名上传地址
   *
   * 每次只签一个分片，避免一次生成上百个地址且受有效期限制。
   */
  async getPartUrl(uploadId: string, index: number) {
    const session = await this.#assertOwnedSession(uploadId)

    if (index >= session.totalChunks) {
      throw new HTTPError({
        status: 400,
        message: '分片序号超出范围',
      })
    }

    const url = await presignUploadPart(session.key, session.s3UploadId, index + 1, PART_URL_EXPIRES_IN)

    return {
      url,
      expiresIn: PART_URL_EXPIRES_IN,
    }
  }

  /** 合并分片：校验分片完整性后合并，再按文件头校验类型并登记 */
  async completeUpload(uploadId: string) {
    const session = await this.#assertOwnedSession(uploadId)
    const parts = await listMultipartParts(session.key, session.s3UploadId)
      .catch(() => {
        throw new HTTPError({
          status: 400,
          message: '上传会话已失效，请重新上传',
        })
      })

    if (parts.length !== session.totalChunks) {
      throw new HTTPError({
        status: 400,
        message: `分片不完整，已上传 ${parts.length}/${session.totalChunks}`,
      })
    }

    for (const [index, part] of parts.entries()) {
      if (part.partNumber !== index + 1) {
        throw new HTTPError({
          status: 400,
          message: `分片不完整，缺少第 ${index + 1} 个分片`,
        })
      }

      const expectedSize = this.#expectedChunkSize(session, index)

      if (part.size !== expectedSize) {
        throw new HTTPError({
          status: 400,
          message: `第 ${index + 1} 个分片大小不正确，期望 ${expectedSize} 字节`,
        })
      }
    }

    // 认领会话：并发 complete 只有先删掉会话的一方继续，其余立即失败。
    // 否则失败方会在 catch 里删掉成功方刚登记的对象，DB 记录变成悬挂记录。
    await this.#claimSession(session)

    try {
      await completeMultipart(session.key, session.s3UploadId, parts)

      const head = await readObjectHead(session.key)
      const detected = detectUploadContentType(head)

      if (!detected) {
        throw new HTTPError({
          status: 400,
          message: '不支持的文件类型',
        })
      }

      // 声明了具体类型时，以文件头为准做一次一致性校验
      if (session.contentType !== 'application/octet-stream' && detected !== session.contentType) {
        throw new HTTPError({
          status: 400,
          message: '文件类型与上传声明不一致',
        })
      }

      const result = await this.deps.storageFile.registerUpload({
        key: session.key,
        originalName: session.fileName,
        contentType: detected,
        size: session.size,
        visibility: session.visibility,
        biz: session.biz,
        hash: session.hash,
      })

      await this.#clearSession(session)

      return result
    }
    catch (error) {
      await abortMultipart(session.key, session.s3UploadId)
      await deleteObjects(session.key).catch(() => {})
      await this.#clearSession(session)
      throw error
    }
  }

  /** 中止分片上传，回收存储侧已上传分片 */
  async abortUpload(uploadId: string) {
    const session = await this.#assertOwnedSession(uploadId)

    // 与 complete 互斥：会话已被对方认领时不能再删对象，否则会删掉刚登记的文件
    await this.#claimSession(session)
    await this.#abortSession(session)
  }

  /** 原子认领会话：并发 complete / abort 只有先删掉会话的一方继续 */
  async #claimSession(session: IChunkSession) {
    if (await this.#cache().claim(session.uploadId, { namespace: UPLOAD_NAMESPACE })) {
      return
    }

    throw new HTTPError({
      status: 409,
      message: '上传会话正在处理或已完成',
    })
  }

  #sessionKey(uploadId: string): string {
    return uploadId
  }

  #fingerprintKey(ownerId: string, fingerprint: string): string {
    return `fp:${ownerId}:${fingerprint}`
  }

  /** 最后一个分片按剩余字节计算，其余分片使用固定分片大小 */
  #expectedChunkSize(session: IChunkSession, index: number) {
    return index === session.totalChunks - 1
      ? session.size - session.chunkSize * index
      : session.chunkSize
  }

  /** 组装会话响应，已上传分片取自存储侧的 ListParts 结果 */
  #buildSessionResult(
    session: IChunkSession,
    parts: { partNumber: number, size: number }[],
  ): IStorageChunkSessionResDto {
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
      instant: false,
      file: null,
    }
  }

  /** 读取会话并校验归属，避免凭 uploadId 操作他人上传 */
  async #assertOwnedSession(uploadId: string) {
    const session = await this.#getSession(uploadId)

    if (!session) {
      throw new HTTPError({
        status: 400,
        message: '上传会话不存在或已过期',
      })
    }

    if (session.ownerId !== this.deps.requestContext.requireCurrentUser().id) {
      throw new HTTPError({
        status: 400,
        message: '无权操作该上传会话',
      })
    }

    return session
  }

  /** 从 Redis hash 还原会话 */
  async #getSession(uploadId: string): Promise<IChunkSession | undefined> {
    const sessionFields = await this.#cache().hgetAll(uploadId, { namespace: UPLOAD_NAMESPACE })

    if (!sessionFields) {
      return undefined
    }

    return {
      uploadId: sessionFields.uploadId!,
      ownerId: sessionFields.ownerId!,
      fingerprint: sessionFields.fingerprint!,
      fileName: sessionFields.fileName!,
      size: Number(sessionFields.size),
      chunkSize: Number(sessionFields.chunkSize),
      totalChunks: Number(sessionFields.totalChunks),
      visibility: sessionFields.visibility! as IStorageVisibilityEnumValue,
      biz: sessionFields.biz! as IStorageBizEnumValue,
      key: sessionFields.key!,
      contentType: sessionFields.contentType!,
      s3UploadId: sessionFields.s3UploadId!,
      hash: sessionFields.hash || undefined,
    }
  }

  /** 序列化为 Redis hash 字段，数值统一转字符串 */
  #toHash(session: IChunkSession) {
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
      hash: session.hash ?? '',
    }
  }

  /** 中止存储侧 MPU 并清理会话 */
  async #abortSession(session: IChunkSession) {
    await abortMultipart(session.key, session.s3UploadId)
    await this.#clearSession(session)
  }

  /** 清理会话与指纹映射，允许用户重新上传同一文件 */
  async #clearSession(session: IChunkSession) {
    await this.#cache().delete(
      [
        session.uploadId,
        this.#fingerprintKey(session.ownerId, session.fingerprint),
      ],
      { namespace: UPLOAD_NAMESPACE },
    )
  }
}
