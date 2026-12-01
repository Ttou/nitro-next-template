import type { ConfigurableModuleOptionsFactory } from '@nestjs/common'
import type { Alova, AlovaGenerics, AlovaOptions } from 'alova'

/**
 * alova 模块的配置与实例类型定义。
 */

/** 传给 createAlova 的配置，未提供的项由 defaultOptions 补齐 */
export type AlovaModuleOptions = Partial<AlovaOptions<AlovaGenerics>>

/** 模块内共享的 alova 单例类型 */
export type AlovaInstance = Alova<AlovaGenerics>

/** forRootAsync 场景下由用户工厂返回配置的接口 */
export interface AlovaModuleOptionsFactory extends ConfigurableModuleOptionsFactory<AlovaModuleOptions, 'createAlovaOptions'> {}
