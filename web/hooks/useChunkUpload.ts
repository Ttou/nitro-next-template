import type { IStorageBizEnum, IStorageVisibilityEnum } from '~shared/enums'
import type { StorageChunkInitReqDto, StorageUploadResDto } from '~web/apis/globals'
import { ref } from 'vue'
import { StorageBizEnum, StorageVisibilityEnum } from '~shared/enums'

/** 默认分片大小 */
const DEFAULT_CHUNK_SIZE = 5 * 1024 * 1024

export interface ChunkUploadOptions {
  visibility?: IStorageVisibilityEnum
  biz?: IStorageBizEnum
  chunkSize?: number
}

/**
 * 分片上传
 *
 * 先按文件指纹初始化会话，服务端返回已上传分片后只补传缺失部分；
 * 失败后再次调用 upload 即可从断点继续。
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

  async function upload(file: File, options: ChunkUploadOptions = {}): Promise<StorageUploadResDto> {
    uploading.value = true
    fileName.value = file.name
    totalBytes.value = file.size
    uploadedBytes.value = 0
    percent.value = 0

    try {
      const data: StorageChunkInitReqDto = {
        fingerprint: `${file.name}:${file.size}:${file.lastModified}`,
        fileName: file.name,
        size: file.size,
        chunkSize: options.chunkSize ?? DEFAULT_CHUNK_SIZE,
        visibility: options.visibility ?? StorageVisibilityEnum.PRIVATE,
        biz: options.biz ?? StorageBizEnum.ATTACHMENT,
      }
      const session = await Apis.Storage.chunkInit({ data })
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

        await Apis.Storage.chunkPart({
          pathParams: { uploadId: session.uploadId },
          params: { index },
          data: {
            file: file.slice(start, end),
          },
        })

        uploadedTotal += end - start
        updateProgress(uploadedTotal)
      }

      const result = await Apis.Storage.chunkComplete({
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

    await Apis.Storage.chunkAbort({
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
