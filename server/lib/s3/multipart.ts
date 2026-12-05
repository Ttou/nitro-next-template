/**
 * 分片上传管理：创建、列举、合并与中止，分片数据由客户端凭预签名地址直写存储。
 */
import { AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateMultipartUploadCommand, ListMultipartUploadsCommand, ListPartsCommand } from '@aws-sdk/client-s3'
import { resolve } from '~server/container'
import { ObjectStorage } from '~server/container/infra/storage'

/** 存储侧返回的分片信息 */
export interface S3MultipartPart {
  partNumber: number
  size: number
  etag: string
}

/** 存储侧尚未完成的分片上传 */
export interface S3MultipartUpload {
  key: string
  uploadId: string
  initiated: Date
}

export async function createMultipart(key: string, contentType: string) {
  const response = await resolve(ObjectStorage).client.send(new CreateMultipartUploadCommand({
    Bucket: resolve(ObjectStorage).bucket,
    Key: key,
    ContentType: contentType,
  }))

  if (!response.UploadId) {
    throw new Error('创建分片上传失败：存储服务未返回 UploadId')
  }

  return response.UploadId
}

/** 列出已上传分片，自动翻页，供断点续传与合并前校验使用 */
export async function listMultipartParts(key: string, uploadId: string) {
  const parts: S3MultipartPart[] = []
  let marker: string | undefined

  do {
    const response = await resolve(ObjectStorage).client.send(new ListPartsCommand({
      Bucket: resolve(ObjectStorage).bucket,
      Key: key,
      UploadId: uploadId,
      PartNumberMarker: marker,
    }))

    for (const part of response.Parts ?? []) {
      if (part.PartNumber && part.Size !== undefined && part.ETag) {
        parts.push({
          partNumber: part.PartNumber,
          size: part.Size,
          etag: part.ETag,
        })
      }
    }

    marker = response.IsTruncated
      ? response.NextPartNumberMarker
      : undefined
  } while (marker)

  return parts.sort((a, b) => a.partNumber - b.partNumber)
}

export async function completeMultipart(key: string, uploadId: string, parts: S3MultipartPart[]) {
  await resolve(ObjectStorage).client.send(new CompleteMultipartUploadCommand({
    Bucket: resolve(ObjectStorage).bucket,
    Key: key,
    UploadId: uploadId,
    MultipartUpload: {
      Parts: parts.map(part => ({
        PartNumber: part.partNumber,
        ETag: part.etag,
      })),
    },
  }))
}

/** 中止分片上传，已上传分片由存储服务回收 */
export async function abortMultipart(key: string, uploadId: string) {
  await resolve(ObjectStorage).client.send(new AbortMultipartUploadCommand({
    Bucket: resolve(ObjectStorage).bucket,
    Key: key,
    UploadId: uploadId,
  })).catch(() => {})
}

/** 列出全部未完成的分片上传，自动翻页，供超期回收使用 */
export async function listMultipartUploads() {
  const uploads: S3MultipartUpload[] = []
  let keyMarker: string | undefined
  let uploadIdMarker: string | undefined

  do {
    const response = await resolve(ObjectStorage).client.send(new ListMultipartUploadsCommand({
      Bucket: resolve(ObjectStorage).bucket,
      KeyMarker: keyMarker,
      UploadIdMarker: uploadIdMarker,
    }))

    for (const upload of response.Uploads ?? []) {
      if (upload.Key && upload.UploadId && upload.Initiated) {
        uploads.push({
          key: upload.Key,
          uploadId: upload.UploadId,
          initiated: upload.Initiated,
        })
      }
    }

    keyMarker = response.IsTruncated
      ? response.NextKeyMarker
      : undefined
    uploadIdMarker = response.IsTruncated
      ? response.NextUploadIdMarker
      : undefined
  } while (keyMarker || uploadIdMarker)

  return uploads
}
