import { Global, Module } from '@nestjs/common'
import { ImportTaskStoreService } from './import-task.store'

/**
 * 全局导入任务暂存模块，提供跨请求的任务存取能力
 */
@Global()
@Module({
  providers: [ImportTaskStoreService],
  exports: [ImportTaskStoreService],
})
export class ImportTaskStoreModule {}
