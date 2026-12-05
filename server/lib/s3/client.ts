import { resolve } from '~server/container'
import { AppConfigService } from '~server/container/infra/config'
/**
 * S3 兼容存储的配置读取与对象地址拼接；客户端实例由 storageProvider 管理。
 */

export function getStorageS3() {
  return resolve(AppConfigService).value.storage.s3
}

/** RFC 3986 编码，S3 签名要求对 `!'()*` 也做转义 */
export function encodeKeyPath(key: string) {
  return key
    .split('/')
    .map(segment => encodeURIComponent(segment).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`))
    .join('/')
}

/** 公开对象的直连地址，只有 public/ 前缀匿名可读 */
export function publicObjectUrl(key: string) {
  const base = getStorageS3().publicUrl.replace(/\/+$/, '')

  return `${base}/${encodeKeyPath(key)}`
}
