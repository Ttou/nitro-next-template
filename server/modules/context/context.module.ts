import { Global, Module } from '@nestjs/common'
import { ContextService } from './context.service'

/**
 * 全局请求上下文模块，导出 `ContextService` 供任意模块注入
 */
@Global()
@Module({
  providers: [ContextService],
  exports: [ContextService],
})
export class ContextModule {}
