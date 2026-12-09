import type { IConfig } from './config.interface'
import { Inject, Injectable } from '@nestjs/common'
import { CONFIG } from './config.constant'

/**
 * 应用配置服务：提供对 Nacos 加载并计算完成的配置的类型化只读访问。
 *
 * 配置由 `ConfigModule` 在启动阶段完成，这里只读取结果。
 */
@Injectable()
export class ConfigService {
  constructor(
    @Inject(CONFIG) private readonly config: IConfig,
  ) {}

  /** 读取顶层配置块；缺失时返回 undefined */
  get<T = unknown>(key: keyof IConfig): T | undefined {
    return this.config[key] as T | undefined
  }

  /** 读取顶层配置块；缺失时抛错，避免带着空配置继续运行 */
  getOrThrow<T = unknown>(key: keyof IConfig): T {
    const value = this.config[key]

    if (value === undefined) {
      throw new Error(`缺少应用配置：${String(key)}`)
    }

    return value as T
  }
}
