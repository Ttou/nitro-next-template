/**
 * 分片上传服务：创建、续传、合并与中止分片任务，分片内容由客户端直传存储。
 */
import type { StorageChunkInitReqDto, StorageChunkSessionResDto } from '~shared/dtos'
import type { IStorageBizEnum, IStorageVisibilityEnum } from '~shared/enums'
import { HTTPError } from 'nitro/h3'
import { buildStorageKey } from '~server/constants'
import { resolve } from '~server/container'
import { getConfig } from '~server/container/infra/config'
import { getRedisClient } from '~server/container/infra/redis'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { abortMultipart, completeMultipart, createMultipart, deleteObjects, listMultipartParts, presignUploadPart } from '~server/lib/s3'
import { findReusableFile, registerUpload, toUploadResult } from '~server/modules/storage/storage'
import { detectUploadContentType, readObjectHead, resolveUploadContentType } from '~server/modules/storage/storage-content'
import { generateId } from '~shared/utils'

/** 上传会话有效期（秒） */
const SESSION_TTL_SECONDS = 24 * 60 * 60

/** 分片预签名地址有效期（秒） */
const PART_URL_EXPIRES_IN = 15 * 60

function keyPrefix() {
  return [getConfig().appName, 'upload'].join(':')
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
  /** 对象键与元数据在初始化时确定，分片由客户端直传 */
  key: string
  contentType: string
  s3UploadId: string
  /** 文件内容 SHA-256，用于秒传 */
  hash?: string
}

function sessionKey(uploadId: string) {
  return `${keyPrefix()}:${uploadId}`
}

function fingerprintKey(ownerId: string, fingerprint: string) {
  return `${keyPrefix()}:fp:${ownerId}:${fingerprint}`
}

/**
 * 初始化分片上传
 *
 * 内容命中秒传时直接复用已有文件；同指纹会话仍有效时续传并同步已上传分片，
 * 否则中止旧会话后新建上传任务。
 */
export async function initChunkUpload(dto: StorageChunkInitReqDto): Promise<StorageChunkSessionResDto> {
  const ownerId = resolve(RequestContext).requireCurrentUser().id
  const fpKey = fingerprintKey(ownerId, dto.fingerprint)
  const existingId = await getRedisClient().get(fpKey)
  const existing = existingId
    ? await getSession(existingId)
    : undefined

  // 秒传：同一用户已上传过相同内容的文件，直接复用已有记录
  if (dto.hash) {
    const reused = await findReusableFile({
      hash: dto.hash,
      size: dto.size,
      visibility: dto.visibility,
      biz: dto.biz,
      ownerId,
    })

    if (reused) {
      if (existing) {
        await abortSession(existing)
      }

      return {
        uploadId: '',
        chunkSize: dto.chunkSize,
        totalChunks: 0,
        uploadedChunks: [],
        uploadedSize: 0,
        instant: true,
        file: toUploadResult(reused),
      }
    }
  }

  // 断点续传：会话仍有效时直接复用，并从存储侧同步已上传分片
  if (existing && existing.ownerId === ownerId && existing.size === dto.size) {
    try {
      const parts = await listMultipartParts(existing.key, existing.s3UploadId)

      return buildSessionResult(existing, parts)
    }
    catch {
      // 分片上传在存储侧已失效（如被清理），重新创建后从头开始
      existing.s3UploadId = await createMultipart(existing.key, existing.contentType)
      await getRedisClient().hset(sessionKey(existing.uploadId), 's3UploadId', existing.s3UploadId)

      return buildSessionResult(existing, [])
    }
  }

  // 指纹相同但文件大小变化，或旧会话不可复用：先中止旧的存储侧任务
  if (existing) {
    await abortSession(existing)
  }

  const totalChunks = Math.ceil(dto.size / dto.chunkSize)
  const uploadId = generateId()
  const { contentType, extension } = resolveUploadContentType(dto.contentType)
  const key = buildStorageKey(dto.visibility, dto.biz, generateId(), extension)
  const s3UploadId = await createMultipart(key, contentType)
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
    hash: dto.hash,
  }

  await getRedisClient().multi().hset(sessionKey(uploadId), toHash(session)).expire(sessionKey(uploadId), SESSION_TTL_SECONDS).set(fpKey, uploadId, 'EX', SESSION_TTL_SECONDS).exec()

  return buildSessionResult(session, [])
}

/**
 * 分片预签名上传地址
 *
 * 每次只签一个分片，避免一次生成上百个地址且受有效期限制。
 */
export async function getChunkPartUrl(uploadId: string, index: number) {
  const session = await assertOwnedSession(uploadId)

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
export async function completeChunkUpload(uploadId: string) {
  const session = await assertOwnedSession(uploadId)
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

    const expectedSize = expectedChunkSize(session, index)

    if (part.size !== expectedSize) {
      throw new HTTPError({
        status: 400,
        message: `第 ${index + 1} 个分片大小不正确，期望 ${expectedSize} 字节`,
      })
    }
  }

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

    const result = await registerUpload({
      key: session.key,
      originalName: session.fileName,
      contentType: detected,
      size: session.size,
      visibility: session.visibility,
      biz: session.biz,
      hash: session.hash,
    })

    await clearSession(session)

    return result
  }
  catch (error) {
    await abortMultipart(session.key, session.s3UploadId)
    await deleteObjects(session.key).catch(() => {})
    await clearSession(session)
    throw error
  }
}

/** 中止分片上传，回收存储侧已上传分片 */
export async function abortChunkUpload(uploadId: string) {
  const session = await assertOwnedSession(uploadId)

  await abortSession(session)
}

/** 最后一个分片按剩余字节计算，其余分片使用固定分片大小 */
function expectedChunkSize(session: ChunkSession, index: number) {
  return index === session.totalChunks - 1
    ? session.size - session.chunkSize * index
    : session.chunkSize
}

/** 组装会话响应，已上传分片取自存储侧的 ListParts 结果 */
function buildSessionResult(
  session: ChunkSession,
  parts: { partNumber: number, size: number }[],
): StorageChunkSessionResDto {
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
async function assertOwnedSession(uploadId: string) {
  const session = await getSession(uploadId)

  if (!session) {
    throw new HTTPError({
      status: 400,
      message: '上传会话不存在或已过期',
    })
  }

  if (session.ownerId !== resolve(RequestContext).requireCurrentUser().id) {
    throw new HTTPError({
      status: 400,
      message: '无权操作该上传会话',
    })
  }

  return session
}

/** 从 Redis hash 还原会话 */
async function getSession(uploadId: string): Promise<ChunkSession | undefined> {
  const hash = await getRedisClient().hgetall(sessionKey(uploadId))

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
    hash: hash.hash || undefined,
  }
}

/** 序列化为 Redis hash 字段，数值统一转字符串 */
function toHash(session: ChunkSession) {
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
async function abortSession(session: ChunkSession) {
  await abortMultipart(session.key, session.s3UploadId)
  await clearSession(session)
}

/** 清理会话与指纹映射，允许用户重新上传同一文件 */
async function clearSession(session: ChunkSession) {
  await getRedisClient().del(
    sessionKey(session.uploadId),
    fingerprintKey(session.ownerId, session.fingerprint),
  )
}
