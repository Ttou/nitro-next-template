import { Global, Module } from '@nestjs/common'
import { RemoteIpService } from './remote.service'

/**
 * 全局远程 IP 服务模块，供日志类消费者注入
 */
@Global()
@Module({
  providers: [RemoteIpService],
  exports: [RemoteIpService],
})
export class RemoteModule {}
