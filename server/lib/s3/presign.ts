/**
 * 预签名地址：下载链接支持 RFC 6266 文件名，直传与分片链接供浏览器直接写入存储。
 */
import { GetObjectCommand, PutObjectCommand, UploadPartCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { resolve } from '~server/container'
import { ObjectStorage } from '~server/container/infra/storage'

/** 私密文件签名地址有效期（秒） */
export const SIGNED_URL_EXPIRES_IN = 300

/**
 * `attachment; filename="..."; filename*=UTF-8''...`：ASCII 回退与精确文件名。
 * 引号、反斜杠与控制字符无法突破响应头。
 */
export function contentDisposition(type: 'inline' | 'attachment', filename?: string) {
  if (filename === undefined) {
    return type
  }

  const slash = filename.replace(/\\/g, '/').lastIndexOf('/')
  const name = (slash >= 0
    ? filename.slice(slash + 1)
    : filename) || 'download'
  const fallback = name.replace(/[^\x20-\x7E]|["\\%]/g, '_')
  const exact = encodeURIComponent(name).replace(/['()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)

  return fallback === name
    ? `${type}; filename="${name}"`
    : `${type}; filename="${fallback}"; filename*=UTF-8''${exact}`
}

export async function signedGetUrl(key: string, options: {
  expiresIn?: number
  disposition?: 'inline' | 'attachment'
  filename?: string
} = {}) {
  const { expiresIn = SIGNED_URL_EXPIRES_IN, disposition, filename } = options
  const responseContentDisposition = filename !== undefined || disposition !== undefined
    ? contentDisposition(disposition ?? 'attachment', filename)
    : undefined

  return await getSignedUrl(resolve(ObjectStorage).client, new GetObjectCommand({
    Bucket: resolve(ObjectStorage).bucket,
    Key: key,
    ResponseContentDisposition: responseContentDisposition,
  }), { expiresIn })
}

/** 直传整个文件：返回地址与客户端必须携带的请求头 */
export async function presignPutObject(key: string, contentType: string, expiresIn: number) {
  const headers = { 'content-type': contentType }
  const url = await getSignedUrl(resolve(ObjectStorage).client, new PutObjectCommand({
    Bucket: resolve(ObjectStorage).bucket,
    Key: key,
    ContentType: contentType,
  }), {
    expiresIn,
    // 与旧实现一致：客户端必须按声明的类型上传
    signableHeaders: new Set([
      'content-type',
    ]),
  })

  return { url, headers }
}

/** 分片预签名地址，客户端直接 PUT 分片内容 */
export async function presignUploadPart(key: string, uploadId: string, partNumber: number, expiresIn: number) {
  return await getSignedUrl(resolve(ObjectStorage).client, new UploadPartCommand({
    Bucket: resolve(ObjectStorage).bucket,
    Key: key,
    UploadId: uploadId,
    PartNumber: partNumber,
  }), { expiresIn })
}
