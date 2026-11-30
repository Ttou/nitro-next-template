import { Module } from '@nestjs/common'
import { S3MultipartClient } from './s3-multipart.client'
import { StorageChunkService } from './storage-chunk.service'
import { StorageController } from './storage.controller'
import { StorageService } from './storage.service'

@Module({
  controllers: [StorageController],
  providers: [StorageService, StorageChunkService, S3MultipartClient],
})
export class StorageModule {}
