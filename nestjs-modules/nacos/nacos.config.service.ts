import type { OnModuleDestroy } from '@nestjs/common'
import type { INacosClientHandle, NacosModuleOptions } from './nacos.interface'
import { env } from 'node:process'
import { Inject, Injectable } from '@nestjs/common'
import { createNacosClient, fetchNacosConfig } from './nacos.client'
import { NACOS_OPTIONS } from './nacos.constant'
import { NacosConfigError } from './nacos.error'
import { parseNacosConfig } from './nacos.parser'

/**
 * Nacos 配置服务。
 *
 * 启动阶段一次性拉取 YAML 配置并保存原始对象快照，不订阅变更；
 * `load()` 幂等，已加载时复用同一个 Promise，退出时关闭 Nacos 客户端。
 */
@Injectable()
export class NacosConfigService implements OnModuleDestroy {
  private config?: Record<string, unknown>
  private handle?: INacosClientHandle
  private loading?: Promise<Record<string, unknown>>

  constructor(
    @Inject(NACOS_OPTIONS) private readonly options: NacosModuleOptions,
  ) {}

  /** 加载配置（幂等）；失败时启动直接终止 */
  load(): Promise<Record<string, unknown>> {
    if (this.config) {
      return Promise.resolve(this.config)
    }

    this.loading ??= this.doLoad()

    return this.loading
  }

  /** 当前配置快照；未加载时抛错，避免读到空配置 */
  getConfig(): Record<string, unknown> {
    if (!this.config) {
      throw new NacosConfigError('Nacos 配置尚未加载')
    }

    return this.config
  }

  /** 按顶层键读取配置 */
  get(key: string): unknown {
    return this.getConfig()[key]
  }

  onModuleDestroy(): void {
    this.handle?.client.close()
    this.handle = undefined
    this.config = undefined
    this.loading = undefined
  }

  private async doLoad(): Promise<Record<string, unknown>> {
    const handle = await createNacosClient(this.options)

    try {
      const content = await fetchNacosConfig(handle.client, this.options)
      const config = parseNacosConfig(content)

      this.handle = handle
      this.config = config

      console.warn(`[config] env=${this.appEnv()} source=nacos url=${this.options.url} dataId=${this.options.dataId} group=${this.options.group}`)

      return config
    }
    catch (error) {
      handle.client.close()
      throw error
    }
  }

  private appEnv(): string {
    return env.APP_ENV ?? 'dev'
  }
}
