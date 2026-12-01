import { Inject } from '@nestjs/common'
import { ALOVA_INSTANCE } from './alova.constant'

/**
 * 注入 alova 实例的装饰器，等价于 `@Inject(ALOVA_INSTANCE)`，
 * 避免业务侧直接引用内部 token
 */
export function InjectAlova(): ReturnType<typeof Inject> {
  return Inject(ALOVA_INSTANCE)
}
