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
export class StorageModule {}
