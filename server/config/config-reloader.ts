import type { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common'
import type { Subject } from 'rxjs'
import type { IConfig } from './config.interface'
import type { HotReloadableConfigKey } from './configuration'
import type { IRuntimeConfig } from './runtime-config'
import { Inject, Injectable, Logger } from '@nestjs/common'
import { isEqual } from 'es-toolkit'
import { NacosConfigService } from '~nestjs-modules/nacos'
import { CONFIG, CONFIG_CHANGES } from './config.constant'
import { applyHotReloadableConfig, HOT_RELOADABLE_CONFIG_KEYS } from './configuration'
import { assertRuntimeConfig } from './runtime-config'

const HOT_KEYS = new Set<string>(HOT_RELOADABLE_CONFIG_KEYS)

function isHotKey(key: string): key is HotReloadableConfigKey {
  return HOT_KEYS.has(key)
}

/**
 * 配置热更新：订阅 Nacos 变更，校验后写入现有 CONFIG 对象。
 *
 * 只热更 `HOT_RELOADABLE_CONFIG_KEYS` 内的配置块，其余配置在模块初始化时消费，
 * 变更时记录“需重启生效”的告警，避免误以为已经动态生效。
 */
@Injectable()
export class ConfigReloader implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ConfigReloader.name)
  private current?: IRuntimeConfig

  constructor(
    private readonly nacos: NacosConfigService,
    @Inject(CONFIG) private readonly config: IConfig,
    @Inject(CONFIG_CHANGES) private readonly changes: Subject<IConfig>,
  ) {}

  onApplicationBootstrap(): void {
    this.current = assertRuntimeConfig(this.nacos.getConfig())

    this.nacos.watch(raw => this.apply(raw))

    this.logger.log(`已订阅 Nacos 配置变更，可热更配置：${HOT_RELOADABLE_CONFIG_KEYS.join(', ')}`)
  }

  onModuleDestroy(): void {
    this.changes.complete()
  }

  private apply(raw: Record<string, unknown>): void {
    const previous = this.current

    if (!previous) {
      return
    }

    let runtime: IRuntimeConfig

    try {
      runtime = assertRuntimeConfig(raw)
    }
    catch (error) {
      this.logger.error(
        `配置变更校验失败，保留旧配置：${error instanceof Error
          ? error.message
          : String(error)}`,
      )
      return
    }

    const changed = (Object.keys(runtime) as (keyof IRuntimeConfig)[])
      .filter(key => !isEqual(previous[key], runtime[key]))

    if (changed.length === 0) {
      return
    }

    const hotKeys = changed.filter(key => isHotKey(key))
    const restartKeys = changed.filter(key => !isHotKey(key))

    if (hotKeys.length > 0) {
      applyHotReloadableConfig(this.config, runtime)

      this.logger.log(`配置已热更新：${hotKeys.join(', ')}`)
    }

    if (restartKeys.length > 0) {
      this.logger.warn(`配置已变更，需重启生效：${restartKeys.join(', ')}`)
    }

    this.current = runtime

    if (hotKeys.length > 0) {
      this.changes.next(this.config)
    }
  }
}
