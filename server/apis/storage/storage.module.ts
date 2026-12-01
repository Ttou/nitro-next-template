/**
 * 文件存储模块，注册文件记录服务、直传 / 分片上传服务与 S3 客户端。
 */
import { Module } from '@nestjs/common'
import { S3MultipartClient } from './s3-multipart.client'
import { StorageChunkService } from './storage-chunk.service'
import { StorageDirectService } from './storage-direct.service'
import { StorageController } from './storage.controller'
import { StorageService } from './storage.service'

@Module({
  controllers: [StorageController],
  providers: [
    StorageService,
    StorageChunkService,
    StorageDirectService,
    S3MultipartClient,
  ],
})
/** 提供文件上传、访问与管理的全部接口 */
export class StorageModule {}
