import type { ConfigurableModuleOptionsFactory } from '@nestjs/common'
import type { RedisOptions } from 'ioredis'

/**
 * Redis 模块配置：复用 ioredis 的连接参数（host / port / db / password 等）。
 *
 * 去掉 `replyMapping`，统一使用默认的 RESP2 回复映射，避免连接类型被泛型收窄。
 */
export type RedisModuleOptions = Omit<RedisOptions, 'replyMapping'>

export interface RedisModuleOptionsFactory extends ConfigurableModuleOptionsFactory<RedisModuleOptions, 'createRedisOptions'> {}
