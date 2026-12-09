import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common'
import type { Observable } from 'rxjs'
import { FileInterceptor } from '@nestjs/platform-node'
import { uploadToDisk } from '@nestjs/storage'
import { s3Disk } from '~server/config'

type FileInterceptorOptions = NonNullable<Parameters<typeof FileInterceptor>[1]>
type S3UploadOptions = Omit<NonNullable<Parameters<typeof uploadToDisk>[0]>, 'disk'>

export interface S3FileInterceptorOptions extends Omit<FileInterceptorOptions, 'storage'> {
  /** 除磁盘实例外的上传引擎参数，磁盘在首次请求时从 Nacos 配置解析 */
  upload: S3UploadOptions
}

/**
 * 基于 Nacos 配置创建上传拦截器。
 *
 * `FileInterceptor` 的存储引擎在模块导入阶段就会求值，而 S3 磁盘依赖启动后
 * 才从 Nacos 加载的配置；因此在首次请求时再实例化 multer 拦截器，避免捕获空配置。
 */
export function s3FileInterceptor(fieldName: string, options: S3FileInterceptorOptions): NestInterceptor {
  const { upload, ...fileOptions } = options
  let delegate: NestInterceptor | undefined

  return {
    intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> | Promise<Observable<unknown>> {
      delegate ??= new (FileInterceptor(fieldName, {
        ...fileOptions,
        storage: uploadToDisk({
          ...upload,
          disk: s3Disk,
        }),
      }))()

      return delegate.intercept(context, next)
    },
  }
}
