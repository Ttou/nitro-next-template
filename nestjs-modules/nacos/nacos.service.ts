import type { OnModuleDestroy } from '@nestjs/common'
import type { IRuntimeConfig } from './nacos.interface'
import { Injectable } from '@nestjs/common'
import { closeNacosClient, getNacosRuntimeConfig, loadNacosRuntimeConfig } from './nacos.client'

/**
 * Nacos 配置服务。
 *
 * 应用配置在 Nest 初始化阶段由 `configuration` 工厂一次性拉取，不订阅变更；
 * 这里只提供已加载快照的只读访问，并在应用关闭时释放 Nacos 客户端。
 */
@Injectable()
export class NacosService implements OnModuleDestroy {
  /** 加载配置（幂等）；已加载时复用同一个 Promise */
  load(): Promise<IRuntimeConfig> {
    return loadNacosRuntimeConfig()
  }

  /** 当前配置快照 */
  getConfig(): IRuntimeConfig {
    return getNacosRuntimeConfig()
  }

  /** 按顶层键读取配置 */
  get<T = unknown>(key: keyof IRuntimeConfig): T {
    return getNacosRuntimeConfig()[key] as T
  }

  onModuleDestroy(): void {
    closeNacosClient()
  }
}
