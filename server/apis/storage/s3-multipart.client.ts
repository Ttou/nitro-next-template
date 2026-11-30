import type { S3Credentials } from '@nestjs/storage'
import { Buffer } from 'node:buffer'
import { createHash, createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { env } from 'node:process'
import { Injectable } from '@nestjs/common'
import { s3DiskOptions } from '~server/configs'

const ALGORITHM = 'AWS4-HMAC-SHA256'
const UNSIGNED_PAYLOAD = 'UNSIGNED-PAYLOAD'
const SERVICE = 's3'

export interface S3MultipartPart {
  partNumber: number
  size: number
  etag: string
}

function encodeRfc3986(value: string) {
  return encodeURIComponent(value).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
}

function encodeKeyPath(key: string) {
  return key.split('/').map(encodeRfc3986).join('/')
}

function sha256Hex(data: string | Uint8Array) {
  return createHash('sha256').update(data).digest('hex')
}

function amzDate(date: Date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

function canonicalQuery(pairs: Iterable<[string, string]>) {
  return [...pairs]
    .map(([name, value]) => [
      encodeRfc3986(name),
      encodeRfc3986(value),
    ] as const)
    .sort(([nameA, valueA], [nameB, valueB]) => (nameA < nameB
      ? -1
      : nameA > nameB
        ? 1
        : valueA < valueB
          ? -1
          : valueA > valueB
            ? 1
            : 0))
    .map(([name, value]) => `${name}=${value}`)
    .join('&')
}

function canonicalHeaders(headers: Iterable<[string, string]>) {
  const merged = new Map<string, string[]>()

  for (const [name, value] of headers) {
    const lower = name.toLowerCase()
    const list = merged.get(lower) ?? []
    list.push(value.trim().replace(/\s+/g, ' '))
    merged.set(lower, list)
  }

  const names = [
    ...merged.keys(),
  ].sort()

  return {
    canonical: names.map(name => `${name}:${merged.get(name)!.join(',')}\n`).join(''),
    signed: names.join(';'),
  }
}

function canonicalRequest(input: {
  method: string
  path: string
  query: Iterable<[string, string]>
  headers: Iterable<[string, string]>
  payloadHash: string
}) {
  const { canonical, signed } = canonicalHeaders(input.headers)

  return {
    request: [
      input.method,
      input.path || '/',
      canonicalQuery(input.query),
      canonical,
      signed,
      input.payloadHash,
    ].join('\n'),
    signed,
  }
}

function credentialScope(date: Date, region: string) {
  return `${amzDate(date).slice(0, 8)}/${region}/${SERVICE}/aws4_request`
}

function signature(secretAccessKey: string, date: Date, region: string, toSign: string) {
  const hmac = (key: string | Buffer, data: string) => createHmac('sha256', key).update(data, 'utf8').digest()
  const dateKey = hmac(`AWS4${secretAccessKey}`, amzDate(date).slice(0, 8))
  const regionKey = hmac(dateKey, region)
  const serviceKey = hmac(regionKey, SERVICE)
  const signingKey = hmac(serviceKey, 'aws4_request')

  return createHmac('sha256', signingKey).update(toSign, 'utf8').digest('hex')
}

function stringToSign(request: string, date: Date, scope: string) {
  return [
    ALGORITHM,
    amzDate(date),
    scope,
    sha256Hex(request),
  ].join('\n')
}

/** 请求头形式的 SigV4 签名，用于服务端发起的 MPU 管理请求 */
function signHeaders(input: {
  method: string
  url: URL
  headers: Record<string, string>
  payloadHash: string
  credentials: S3Credentials
  region: string
}) {
  const date = new Date()
  const headers: Record<string, string> = {
    ...input.headers,
    'host': input.url.host,
    'x-amz-date': amzDate(date),
  }

  if (input.credentials.sessionToken) {
    headers['x-amz-security-token'] = input.credentials.sessionToken
  }

  const { request, signed } = canonicalRequest({
    method: input.method,
    path: input.url.pathname,
    query: input.url.searchParams,
    headers: Object.entries(headers),
    payloadHash: input.payloadHash,
  })
  const scope = credentialScope(date, input.region)
  const sig = signature(input.credentials.secretAccessKey, date, input.region, stringToSign(request, date, scope))

  headers.authorization = `${ALGORITHM} Credential=${input.credentials.accessKeyId}/${scope}, SignedHeaders=${signed}, Signature=${sig}`
  // fetch 会根据 URL 自动设置 Host，显式传入会报错
  delete headers.host

  return headers
}

/** 查询参数形式的 SigV4 签名，用于下发给浏览器的预签名 PUT 地址 */
function presignPutUrl(input: {
  url: URL
  headers: Record<string, string>
  expiresInSeconds: number
  credentials: S3Credentials
  region: string
}) {
  const date = new Date()
  const url = new URL(input.url)
  const headers = { ...input.headers, host: url.host }
  const scope = credentialScope(date, input.region)
  const signedHeaders = Object.keys(headers)
    .map(name => name.toLowerCase())
    .sort()
    .join(';')

  url.searchParams.set('X-Amz-Algorithm', ALGORITHM)
  url.searchParams.set('X-Amz-Credential', `${input.credentials.accessKeyId}/${scope}`)
  url.searchParams.set('X-Amz-Date', amzDate(date))
  url.searchParams.set('X-Amz-Expires', String(input.expiresInSeconds))
  url.searchParams.set('X-Amz-SignedHeaders', signedHeaders)

  if (input.credentials.sessionToken) {
    url.searchParams.set('X-Amz-Security-Token', input.credentials.sessionToken)
  }

  const { request } = canonicalRequest({
    method: 'PUT',
    path: url.pathname,
    query: url.searchParams,
    headers: Object.entries(headers),
    payloadHash: UNSIGNED_PAYLOAD,
  })
  const sig = signature(input.credentials.secretAccessKey, date, input.region, stringToSign(request, date, scope))

  url.searchParams.set('X-Amz-Signature', sig)
  // URLSearchParams 会把空格写成 +，按签名时的编码重写查询串
  url.search = [...url.searchParams]
    .map(([name, value]) => `${encodeRfc3986(name)}=${encodeRfc3986(value)}`)
    .join('&')

  return url
}

function decodeXml(value: string) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, '\'')
    .replace(/&amp;/g, '&')
}

function encodeXml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function xmlText(xml: string, tag: string) {
  const matched = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))

  return matched
    ? decodeXml(matched[1]!)
    : undefined
}

/**
 * S3 分片直传客户端
 *
 * 服务端只负责创建 / 合并 / 中止分片上传，分片数据由客户端凭预签名地址直接写入存储，
 * 不再经过应用转发。
 */
@Injectable()
export class S3MultipartClient {
  private readonly bucket: string
  private readonly region: string
  private readonly endpoint: URL
  private readonly pathStyle: boolean
  private readonly prefix: string
  private readonly credentials: S3Credentials | (() => S3Credentials | Promise<S3Credentials>)
  private readonly encryptionHeaders: Record<string, string>

  constructor() {
    const storage = s3DiskOptions

    this.bucket = storage.bucket
    this.region = storage.region ?? 'us-east-1'
    this.endpoint = new URL(storage.endpoint ?? `https://s3.${this.region}.amazonaws.com`)
    this.prefix = storage.prefix ?? ''
    this.encryptionHeaders = {}

    if (storage.serverSideEncryption) {
      this.encryptionHeaders['x-amz-server-side-encryption'] = storage.serverSideEncryption
    }

    if (storage.kmsKeyId) {
      this.encryptionHeaders['x-amz-server-side-encryption-aws-kms-key-id'] = storage.kmsKeyId
    }

    const hostIsIp = isIP(this.endpoint.hostname.replace(/^\[|\]$/g, '')) !== 0
    const dnsCompatible = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(this.bucket)
      || (this.endpoint.protocol === 'http:'
        && /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(this.bucket)
        && !this.bucket.includes('..'))

    this.pathStyle = storage.forcePathStyle === true || hostIsIp || !dnsCompatible
    this.credentials = storage.credentials ?? {
      accessKeyId: env.AWS_ACCESS_KEY_ID ?? '',
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY ?? '',
      sessionToken: env.AWS_SESSION_TOKEN,
    }
  }

  /** 创建分片上传，返回 S3 的 UploadId */
  async createMultipart(key: string, contentType: string) {
    const response = await this.send('POST', key, [
      ['uploads', ''],
    ], {
      'content-type': contentType,
      ...this.encryptionHeaders,
    })
    const uploadId = xmlText(await response.text(), 'UploadId')

    if (!uploadId) {
      throw new Error('创建分片上传失败：存储服务未返回 UploadId')
    }

    return uploadId
  }

  /** 列出已上传分片，用于断点续传与合并前校验 */
  async listParts(key: string, uploadId: string): Promise<S3MultipartPart[]> {
    const response = await this.send('GET', key, [
      ['uploadId', uploadId],
    ])
    const xml = await response.text()

    return [
      ...xml.matchAll(/<Part>([\s\S]*?)<\/Part>/g),
    ]
      .map((matched) => {
        const part = matched[1]!

        return {
          partNumber: Number(xmlText(part, 'PartNumber')),
          size: Number(xmlText(part, 'Size')),
          etag: xmlText(part, 'ETag') ?? '',
        }
      })
      .filter(part => Number.isInteger(part.partNumber) && part.partNumber > 0 && part.etag)
      .sort((a, b) => a.partNumber - b.partNumber)
  }

  /** 分片预签名地址，客户端直接 PUT 分片内容 */
  async presignPartUrl(key: string, uploadId: string, partNumber: number, expiresInSeconds: number) {
    const credentials = await this.getCredentials()
    const url = this.objectUrl(key, [
      [
        'partNumber',
        String(partNumber),
      ],
      ['uploadId', uploadId],
    ])

    return presignPutUrl({
      url,
      headers: {},
      expiresInSeconds,
      credentials,
      region: this.region,
    }).toString()
  }

  /** 合并分片 */
  async completeMultipart(key: string, uploadId: string, parts: S3MultipartPart[]) {
    const xml = `<CompleteMultipartUpload>${
      parts
        .map(part => `<Part><PartNumber>${part.partNumber}</PartNumber><ETag>${encodeXml(part.etag)}</ETag></Part>`)
        .join('')
    }</CompleteMultipartUpload>`
    const response = await this.send(
      'POST',
      key,
      [
        ['uploadId', uploadId],
      ],
      { 'content-type': 'application/xml' },
      Buffer.from(xml),
    )
    const body = await response.text()

    // S3 合并接口可能返回 200 但响应体是错误文档
    if (body.includes('<Error>')) {
      throw new Error(`合并分片失败：${xmlText(body, 'Code') ?? 'UnknownError'} ${xmlText(body, 'Message') ?? ''}`.trim())
    }
  }

  /** 中止分片上传，已上传分片由存储服务回收 */
  async abortMultipart(key: string, uploadId: string) {
    await this.send('DELETE', key, [
      ['uploadId', uploadId],
    ]).catch(() => {})
  }

  private async getCredentials() {
    return typeof this.credentials === 'function'
      ? await this.credentials()
      : this.credentials
  }

  private objectUrl(key: string, query: [string, string][] = []) {
    const path = encodeKeyPath(this.prefix + key)
    const search = query.length
      ? `?${query
        .map(([name, value]) => value === '' && name === 'uploads'
          ? encodeRfc3986(name)
          : `${encodeRfc3986(name)}=${encodeRfc3986(value)}`)
        .join('&')}`
      : ''
    const origin = `${this.endpoint.protocol}//${this.pathStyle
      ? this.endpoint.host
      : `${this.bucket}.${this.endpoint.host}`}`

    return new URL(`${origin}/${this.pathStyle
      ? `${this.bucket}/${path}`
      : path}${search}`)
  }

  private async send(
    method: string,
    key: string,
    query: [string, string][] = [],
    headers: Record<string, string> = {},
    body?: Uint8Array,
  ) {
    const url = this.objectUrl(key, query)
    const credentials = await this.getCredentials()
    const payloadHash = body
      ? sha256Hex(body)
      : sha256Hex('')
    const signedHeaders = signHeaders({
      method,
      url,
      headers: {
        ...headers,
        // RustFS 等实现要求所有请求显式携带该头
        'x-amz-content-sha256': payloadHash,
      },
      payloadHash,
      credentials,
      region: this.region,
    })
    const response = await fetch(url, {
      method,
      headers: signedHeaders,
      body: body
        ? Buffer.from(body)
        : undefined,
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')

      throw new Error(`存储服务请求失败：${response.status}${detail
        ? ` ${detail.slice(0, 200)}`
        : ''}`)
    }

    return response
  }
}
