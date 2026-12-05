import type { IStorageBizEnumValue, IStorageVisibilityEnumValue } from '~shared/enums'
import type { IStorageDirectInitReqDto, IStorageUploadResDto } from '~web/apis/globals'
import { hashFile } from './hash'

/** 直传参数：存储可见性、业务归属由调用方决定，压缩仅对图片生效 */
export interface IDirectUploadOptions {
  visibility: IStorageVisibilityEnumValue
  biz: IStorageBizEnumValue
  /** 是否压缩图片（服务端在完成直传后处理） */
  compress?: boolean
}

/**
 * 小文件直传
 *
 * 先计算内容哈希尝试秒传，未命中时凭预签名地址把文件直接 PUT 到存储服务，最后登记文件记录。
 */
export async function uploadDirect(file: File, options: IDirectUploadOptions): Promise<IStorageUploadResDto> {
  const hash = await hashFile(file)
  const data: IStorageDirectInitReqDto = {
    fileName: file.name,
    size: file.size,
    contentType: file.type,
    hash,
    visibility: options.visibility,
    biz: options.biz,
    compress: options.compress ?? false,
  }
  const session = await Apis.StorageDirect.init({ data })

  if (session.instant && session.file) {
    return session.file
  }

  if (!session.url || !session.uploadId) {
    throw new Error('上传初始化失败，请重试')
  }

  const { uploadId, url, headers } = session

  const response = await fetch(url, {
    method: 'PUT',
    headers: (headers ?? {}) as Record<string, string>,
    body: file,
  })

  if (!response.ok) {
    await Apis.StorageDirect.uploadId({
      pathParams: { uploadId },
    }).catch(() => {})

    throw new Error(`文件上传失败（${response.status}）`)
  }

  return await Apis.StorageDirect.complete({
    pathParams: { uploadId },
  })
}
