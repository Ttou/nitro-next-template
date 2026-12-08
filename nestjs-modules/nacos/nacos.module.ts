import { Global, Module } from '@nestjs/common'
import { NacosService } from './nacos.service'

/**
 * Nacos 模块：全局提供 NacosService。
 *
 * 连接参数来自环境变量（`NACOS_*`），应用配置在启动阶段一次性读取，
 * 因此这里不需要 `registerAsync` 注入 ConfigService。
 */
@Global()
@Module({
  providers: [NacosService],
  exports: [NacosService],
})
export class NacosModule {}
