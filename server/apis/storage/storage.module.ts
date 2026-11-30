import { Module } from '@nestjs/common'
import { StorageChunkService } from './storage-chunk.service'
import { StorageController } from './storage.controller'
import { StorageService } from './storage.service'

@Module({
  controllers: [StorageController],
  providers: [StorageService, StorageChunkService],
})
export class StorageModule {}
