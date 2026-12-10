import type { OnModuleDestroy } from '@nestjs/common'
import type { INacosClientHandle, NacosModuleOptions } from './nacos.interface'
import { env } from 'node:process'
import { Inject, Injectable } from '@nestjs/common'
import { createNacosClient, fetchNacosConfig } from './nacos.client'
import { NACOS_OPTIONS } from './nacos.constant'
import { NacosConfigError } from './nacos.error'
import { parseNacosConfig } from './nacos.parser'

/** 配置变更监听：回调收到解析后的完整配置 */
export type NacosConfigChangeListener = (config: Record<string, unknown>) => void

/**
 * Nacos 配置服务。
 *
 * 启动阶段一次性拉取 YAML 配置并保存原始对象快照；`load()` 幂等，已加载时复用同一个 Promise。
 * 需要热更新的调用方通过 `watch()` 订阅变更，退出时统一退订并关闭 Nacos 客户端。
 */
@Injectable()
export class NacosConfigService implements OnModuleDestroy {
  private config?: Record<string, unknown>
  private handle?: INacosClientHandle
  private loading?: Promise<Record<string, unknown>>
  private readonly listeners = new Map<NacosConfigChangeListener, (content: string) => void>()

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

  /**
   * 订阅配置变更：长轮询由 SDK 负责，回调收到解析后的完整配置。
   *
   * 解析失败时保留旧快照并记录错误，避免一次错误发布导致应用崩溃；
   * 同一监听函数重复注册会被忽略。
   */
  watch(listener: NacosConfigChangeListener): void {
    if (!this.handle) {
      throw new NacosConfigError('Nacos 客户端尚未初始化')
    }

    if (this.listeners.has(listener)) {
      return
    }

    const wrapped = (content: string) => {
      try {
        const config = parseNacosConfig(content)

        this.config = config
        listener(config)
      }
      catch (error) {
        console.error('[config] 配置变更解析失败，保留旧配置', error)
      }
    }

    this.handle.client.subscribe({ dataId: this.options.dataId, group: this.options.group }, wrapped)
    this.listeners.set(listener, wrapped)
  }

  onModuleDestroy(): void {
    const handle = this.handle

    if (handle) {
      for (const wrapped of this.listeners.values()) {
        handle.client.unSubscribe({ dataId: this.options.dataId, group: this.options.group }, wrapped)
      }
      handle.client.close()
    }

    this.listeners.clear()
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
