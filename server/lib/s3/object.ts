/**
 * 对象读写：与旧 S3Disk API 对应的最小封装，覆盖上传、读取、删除、探测与遍历。
 */
import { Buffer } from 'node:buffer'
import { DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand } from '@aws-sdk/client-s3'
import { chunk } from 'es-toolkit'
import { resolve } from '~server/container'
import { ObjectStorage } from '~server/container/infra/storage'

/** 单次 DeleteObjects 上限，S3 协议限制 */
const DELETE_BATCH_SIZE = 1000

export interface StoredObject {
  key: string
  size: number
  lastModified: Date
  etag?: string
}

export interface ObjectStat {
  size: number
  contentType: string
  lastModified: Date
}

export async function putObject(key: string, body: Uint8Array, contentType: string) {
  await resolve(ObjectStorage).client.send(new PutObjectCommand({
    Bucket: resolve(ObjectStorage).bucket,
    Key: key,
    Body: body,
    ContentType: contentType,
  }))
}

export async function getObjectBuffer(key: string) {
  const response = await resolve(ObjectStorage).client.send(new GetObjectCommand({
    Bucket: resolve(ObjectStorage).bucket,
    Key: key,
  }))

  return Buffer.from(await response.Body!.transformToByteArray())
}

/** 读取指定字节区间，用于文件头校验 */
export async function getObjectRange(key: string, start: number, end: number) {
  const response = await resolve(ObjectStorage).client.send(new GetObjectCommand({
    Bucket: resolve(ObjectStorage).bucket,
    Key: key,
    Range: `bytes=${start}-${end}`,
  }))

  return Buffer.from(await response.Body!.transformToByteArray())
}

export async function statObject(key: string): Promise<ObjectStat> {
  const response = await resolve(ObjectStorage).client.send(new HeadObjectCommand({
    Bucket: resolve(ObjectStorage).bucket,
    Key: key,
  }))

  return {
    size: response.ContentLength ?? 0,
    contentType: response.ContentType ?? 'application/octet-stream',
    lastModified: response.LastModified ?? new Date(0),
  }
}

/** 批量删除，自动按 1000 个一组拆分 */
export async function deleteObjects(keys: string | string[]) {
  const unique = [
    ...new Set(Array.isArray(keys)
      ? keys
      : [keys]),
  ].filter(Boolean)

  for (const batch of chunk(unique, DELETE_BATCH_SIZE)) {
    await resolve(ObjectStorage).client.send(new DeleteObjectsCommand({
      Bucket: resolve(ObjectStorage).bucket,
      Delete: {
        Objects: batch.map(key => ({ Key: key })),
        Quiet: true,
      },
    }))
  }
}

/** 遍历桶内对象，自动翻页 */
export async function* listAllObjects(prefix = ''): AsyncGenerator<StoredObject> {
  let token: string | undefined

  do {
    const response = await resolve(ObjectStorage).client.send(new ListObjectsV2Command({
      Bucket: resolve(ObjectStorage).bucket,
      Prefix: prefix || undefined,
      ContinuationToken: token,
      MaxKeys: 1000,
    }))

    for (const item of response.Contents ?? []) {
      if (!item.Key) {
        continue
      }

      yield {
        key: item.Key,
        size: item.Size ?? 0,
        lastModified: item.LastModified ?? new Date(0),
        etag: item.ETag,
      }
    }

    token = response.IsTruncated
      ? response.NextContinuationToken
      : undefined
  } while (token)
}
