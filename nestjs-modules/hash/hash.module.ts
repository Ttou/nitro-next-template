import { Module } from '@nestjs/common'
import { ConfigurableModuleClass } from './hash.module-define'
import { HashService } from './hash.service'

/**
 * 哈希模块：提供 HashService，
 * 通过 forRoot / forRootAsync 传入 bcrypt 参数等配置
 */
@Module({
  providers: [HashService],
  exports: [HashService],
})
export class HashModule extends ConfigurableModuleClass {}
