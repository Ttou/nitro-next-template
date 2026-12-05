import type { IStorageBizEnumValue, IStorageVisibilityEnumValue } from '~shared/enums'
import type { IStorageChunkInitReqDto, IStorageUploadResDto } from '~web/apis/globals'
import { ref } from 'vue'
import { StorageBizEnum, StorageVisibilityEnum } from '~shared/enums'
import { hashFile } from '~web/utils'

/** 默认分片大小 */
const DEFAULT_CHUNK_SIZE = 5 * 1024 * 1024

/** 分片上传参数，未传时按私有附件处理 */
export interface IChunkUploadOptions {
  visibility?: IStorageVisibilityEnumValue
  biz?: IStorageBizEnumValue
  chunkSize?: number
}

/**
 * 分片上传（S3 直传）
 *
 * 先按文件指纹初始化会话，服务端创建存储侧分片任务并返回已上传分片；
 * 缺失分片由客户端凭预签名地址直接 PUT 到存储服务，失败后再次调用 upload 即可续传。
 */
export function useChunkUpload() {
  const uploading = ref(false)
  const percent = ref(0)
  const fileName = ref('')
  const uploadedBytes = ref(0)
  const totalBytes = ref(0)

  let uploadId = ''

  function updateProgress(uploaded: number) {
    uploadedBytes.value = uploaded
    percent.value = totalBytes.value > 0
      ? Math.min(99, Math.floor((uploaded / totalBytes.value) * 100))
      : 0
  }

  async function upload(file: File, options: IChunkUploadOptions = {}): Promise<IStorageUploadResDto> {
    uploading.value = true
    fileName.value = file.name
    totalBytes.value = file.size
    uploadedBytes.value = 0
    percent.value = 0

    try {
      const hash = await hashFile(file)
      const data: IStorageChunkInitReqDto = {
        fingerprint: `${file.name}:${file.size}:${file.lastModified}`,
        fileName: file.name,
        size: file.size,
        chunkSize: options.chunkSize ?? DEFAULT_CHUNK_SIZE,
        contentType: file.type,
        hash,
        visibility: options.visibility ?? StorageVisibilityEnum.PRIVATE,
        biz: options.biz ?? StorageBizEnum.ATTACHMENT,
      }
      const session = await Apis.StorageChunks.init({ data })

      // 秒传：同内容文件已存在，无需再上传分片
      if (session.instant && session.file) {
        percent.value = 100
        return session.file
      }

      if (!session.uploadId) {
        throw new Error('上传初始化失败，请重试')
      }

      uploadId = session.uploadId

      const uploaded = new Set(session.uploadedChunks)
      let uploadedTotal = session.uploadedSize

      updateProgress(uploadedTotal)

      for (let index = 0; index < session.totalChunks; index++) {
        if (uploaded.has(index)) {
          continue
        }

        const start = index * session.chunkSize
        const end = Math.min(start + session.chunkSize, file.size)

        const { url } = await Apis.StorageChunks.partUrl({
          pathParams: { uploadId: session.uploadId },
          params: { index },
        })

        // 分片直接 PUT 到存储服务，绕过应用服务器
        const response = await fetch(url, {
          method: 'PUT',
          body: file.slice(start, end),
        })

        if (!response.ok) {
          throw new Error(`第 ${index + 1} 个分片上传失败（${response.status}）`)
        }

        uploadedTotal += end - start
        updateProgress(uploadedTotal)
      }

      const result = await Apis.StorageChunks.complete({
        pathParams: { uploadId: session.uploadId },
      })

      uploadId = ''
      percent.value = 100

      return result
    }
    finally {
      uploading.value = false
    }
  }

  async function abort() {
    if (!uploadId) {
      return
    }

    const id = uploadId
    uploadId = ''

    await Apis.StorageChunks.uploadId({
      pathParams: { uploadId: id },
    }).catch(() => {})
  }

  return {
    uploading,
    percent,
    fileName,
    uploadedBytes,
    totalBytes,
    upload,
    abort,
  }
}
