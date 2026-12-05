/**
 * 小文件直传服务：下发预签名 PUT 地址，完成后校验对象并登记文件记录。
 */
import type { StorageDirectInitReqDto, StorageDirectSessionResDto } from '~shared/dtos'
import type { IStorageBizEnum, IStorageVisibilityEnum } from '~shared/enums'
import { HTTPError } from 'nitro/h3'
import { buildStorageKey } from '~server/constants'
import { resolve } from '~server/container'
import { getConfig } from '~server/container/infra/config'
import { getRedisClient } from '~server/container/infra/redis'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { deleteObjects, presignPutObject, statObject } from '~server/lib/s3'
import { compressImage, findReusableFile, registerUpload, toUploadResult } from '~server/modules/storage/storage'
import { detectUploadContentType, readObjectHead, resolveUploadContentType } from '~server/modules/storage/storage-content'
import { generateId } from '~shared/utils'

/** 会话有效期（秒） */
const SESSION_TTL_SECONDS = 60 * 60

/** 预签名地址有效期（秒） */
const UPLOAD_URL_EXPIRES_IN = 15 * 60

function keyPrefix() {
  return [getConfig().appName, 'upload', 'direct'].join(':')
}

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

function sessionKey(uploadId: string) {
  return `${keyPrefix()}:${uploadId}`
}

/** 初始化直传：命中秒传直接返回已有文件，否则下发预签名 PUT 地址 */
export async function initDirectUpload(dto: StorageDirectInitReqDto): Promise<StorageDirectSessionResDto> {
  const ownerId = resolve(RequestContext).requireCurrentUser().id

  // 秒传：同用户上传过相同内容时直接返回已有文件
  if (dto.hash && !dto.compress) {
    const reused = await findReusableFile({
      hash: dto.hash,
      size: dto.size,
      visibility: dto.visibility,
      biz: dto.biz,
      ownerId,
    })

    if (reused) {
      return {
        instant: true,
        file: toUploadResult(reused),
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

  await getRedisClient().multi().hset(sessionKey(uploadId), toHash(session)).expire(sessionKey(uploadId), SESSION_TTL_SECONDS).exec()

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
export async function completeDirectUpload(uploadId: string) {
  const session = await assertOwnedSession(uploadId)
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
      const compressed = await compressImage(
        { key: session.key, contentType: detected, size: session.size },
        session.visibility,
        session.biz,
      )

      key = compressed.key
      contentType = compressed.contentType
      size = compressed.size
    }

    const result = await registerUpload({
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

    await clearSession(session)

    return result
  }
  catch (error) {
    await deleteObjects(key).catch(() => {})

    if (key !== session.key) {
      await deleteObjects(session.key).catch(() => {})
    }

    await clearSession(session)
    throw error
  }
}

/** 取消直传：删除可能已写入的对象并清理会话 */
export async function abortDirectUpload(uploadId: string) {
  const session = await assertOwnedSession(uploadId)

  await deleteObjects(session.key).catch(() => {})
  await clearSession(session)
}

/** 读取会话并校验归属，避免凭 uploadId 操作他人上传 */
async function assertOwnedSession(uploadId: string) {
  const hash = await getRedisClient().hgetall(sessionKey(uploadId))

  if (!hash || Object.keys(hash).length === 0) {
    throw new HTTPError({
      status: 400,
      message: '上传会话不存在或已过期',
    })
  }

  if (hash.ownerId !== resolve(RequestContext).requireCurrentUser().id) {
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
function toHash(session: DirectSession) {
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

async function clearSession(session: DirectSession) {
  await getRedisClient().del(sessionKey(session.uploadId))
}
