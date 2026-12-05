/**
 * 上传内容类型识别：结合客户端声明与文件头，确定对象类型、后缀与校验结果。
 */
import { ALLOWED_UPLOAD_CONTENT_TYPES } from '~server/core/constants'
import { getObjectRange } from '~server/lib/s3/object'

/** 内容类型对应的对象后缀 */
export const EXTENSION_BY_CONTENT_TYPE: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'image/heic': '.heic',
  'application/pdf': '.pdf',
  'application/zip': '.zip',
}

/** 声明为 zip 容器的 Office 文档，实际类型在落盘后按文件头校验 */
const ZIP_CONTAINER_CONTENT_TYPES = new Set([
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
])

function startsWith(bytes: Uint8Array, signature: number[], offset = 0) {
  return bytes.length >= offset + signature.length && signature.every((byte, index) => bytes[offset + index] === byte)
}

function ascii(text: string) {
  return [
    ...text,
  ].map(char => char.charCodeAt(0))
}

/** 文件头魔数识别，覆盖白名单中的图片与 PDF */
function detectByMagic(bytes: Uint8Array) {
  if (startsWith(bytes, [0xFF, 0xD8, 0xFF])) {
    return 'image/jpeg'
  }
  if (startsWith(bytes, [
    0x89,
    0x50,
    0x4E,
    0x47,
    0x0D,
    0x0A,
    0x1A,
    0x0A,
  ])) {
    return 'image/png'
  }
  if (startsWith(bytes, ascii('GIF87a')) || startsWith(bytes, ascii('GIF89a'))) {
    return 'image/gif'
  }
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) {
    return 'image/webp'
  }
  if (startsWith(bytes, ascii('%PDF-'))) {
    return 'application/pdf'
  }
  if (startsWith(bytes, ascii('ftyp'), 4)) {
    const brand = String.fromCharCode(...bytes.subarray(8, 12))
    if (brand === 'avif' || brand === 'avis') {
      return 'image/avif'
    }
    if ([
      'heic',
      'heix',
      'heim',
      'heis',
    ].includes(brand)) {
      return 'image/heic'
    }
  }

  return undefined
}

/**
 * 根据客户端声明的类型确定对象元数据
 *
 * 白名单内直接采用；Office 文档统一按 zip 容器暂存；其余按二进制处理，最终以文件头识别结果为准。
 */
export function resolveUploadContentType(declared?: string) {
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

/** 按文件头识别上传内容，识别不出或不在白名单内返回 undefined */
export function detectUploadContentType(bytes: Uint8Array) {
  const detected = detectByMagic(bytes.subarray(0, 16))

  if (detected && (ALLOWED_UPLOAD_CONTENT_TYPES as readonly string[]).includes(detected)) {
    return detected
  }

  // zip 容器（含 docx/xlsx）没有独立魔数，按现有单文件上传的约定统一识别为 zip
  if (bytes[0] === 0x50 && bytes[1] === 0x4B && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return 'application/zip'
  }

  return undefined
}

/** 读取对象前 64 字节，用于合并 / 落盘后的文件头校验 */
export async function readObjectHead(key: string) {
  return await getObjectRange(key, 0, 63)
}
