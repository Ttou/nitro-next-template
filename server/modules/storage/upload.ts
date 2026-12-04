import type { H3Event } from 'nitro/h3'
import { Buffer } from 'node:buffer'
import { HTTPError } from 'nitro/h3'

/** xlsx 文件头：ZIP 容器签名 */
const ZIP_MAGIC = Buffer.from([0x50, 0x4B, 0x03, 0x04])

export interface ReceivedFile {
  filename: string
  contentType: string
  data: Buffer
}

export interface ReceiveUploadOptions {
  /** 表单字段名，默认 file */
  field?: string
  /** 单文件字节上限 */
  maxSize: number
  /** 是否要求 ZIP（xlsx）文件头 */
  xlsxOnly?: boolean
  /** 未携带文件时的错误文案 */
  missingMessage?: string
}

/** multipart 边界的开销余量，避免按 content-length 预检时误伤恰好等于上限的文件 */
const MULTIPART_OVERHEAD = 64 * 1024

function assertSize(size: number, maxSize: number) {
  if (size > maxSize) {
    throw new HTTPError({
      status: 413,
      message: '文件大小超出限制',
    })
  }
}

/** 解析 multipart 单文件上传；体积与 xlsx 文件头在此处校验 */
export async function receiveUpload(event: H3Event, options: ReceiveUploadOptions): Promise<ReceivedFile> {
  const { field = 'file', maxSize, xlsxOnly = false, missingMessage = '请上传文件' } = options
  const contentLength = Number(event.req.headers.get('content-length') ?? 0)

  if (contentLength > 0) {
    assertSize(contentLength, maxSize + MULTIPART_OVERHEAD)
  }

  const form = await event.req.formData()
  const file = form.get(field)

  if (!(file instanceof File)) {
    throw new HTTPError({
      status: 400,
      message: missingMessage,
    })
  }

  assertSize(file.size, maxSize)

  const data = Buffer.from(await file.arrayBuffer())

  if (xlsxOnly && !data.subarray(0, ZIP_MAGIC.length).equals(ZIP_MAGIC)) {
    throw new HTTPError({
      status: 400,
      message: '文件格式不正确',
    })
  }

  return {
    filename: file.name,
    contentType: file.type,
    data,
  }
}
