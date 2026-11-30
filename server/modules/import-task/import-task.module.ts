import { Global, Module } from '@nestjs/common'
import { ImportTaskStoreService } from './import-task.store'

@Global()
@Module({
  providers: [ImportTaskStoreService],
  exports: [ImportTaskStoreService],
})
export class ImportTaskStoreModule {}
