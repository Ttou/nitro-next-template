import type { ExecutionContext } from '@nestjs/common'
import type { StringValue } from 'ms'
import { Reflector } from '@nestjs/core'

/**
 * 缓存相关的元数据装饰器，由 CacheInterceptor 通过 Reflector 读取。
 */

/** 指定缓存键：固定字符串，或基于执行上下文动态生成 */
export const CacheKey = Reflector.createDecorator<string | ((context: ExecutionContext) => string)>({
  key: 'cache:key',
})

/** 指定缓存有效期，数字按毫秒、字符串按 ms 格式解析，缺省使用模块配置 */
export const CacheTTL = Reflector.createDecorator<number | StringValue>({
  key: 'cache:ttl',
})
