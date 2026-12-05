import type { AwilixContainer } from 'awilix'
import { asFunction, asValue, createContainer } from 'awilix'
import { AwilixManager } from 'awilix-manager'
import { createLogger } from './logger'

const logger = createLogger('infra')

/** 单个组件探活超时，避免连接异常时启动一直挂起 */
const PROBE_TIMEOUT_MS = 5_000

/**
 * 基础设施 provider：描述第三方组件如何创建、探活与关闭。
 *
 * `key` 是容器注册名，`create` / `probe` 的依赖按参数名从容器解析（awilix PROXY 模式），
 * 因此组件间的依赖关系是显式声明的，不再依赖调用顺序或模块内互相 import。
 */
export interface InfraProvider<T, D = Record<string, unknown>> {
  /** 容器注册名，同时是依赖注入时的参数名 */
  key: string
  /** 日志与实例索引使用的名称 */
  name: string
  /** 执行顺序，越小越先创建、越晚关闭；相同值按注册名排序 */
  order?: number
  create: (deps: D) => T | Promise<T>
  probe?: (value: T, deps: D) => Promise<unknown>
  dispose?: (value: T) => Promise<void> | void
}

/**
 * 容器：PROXY 注入模式，依赖按参数名解析。
 *
 * 必须用 PROXY：CLASSIC 模式靠解析函数参数名，代码压缩后参数名丢失会导致解析失败。
 */
const container = createContainer({ injectionMode: 'PROXY' })

/** 已完成初始化的注册名：只有这些实例会在关闭时释放 */
const initialized = new Set<string>()

/** 测试替身：init 之前用固定值覆盖某个组件 */
const overrides = new Map<string, unknown>()

let manager: AwilixManager | undefined
let registered: InfraProvider<any, any>[] = []

const providerModules = import.meta.glob<Record<string, unknown>>(
  '../infra/*.ts',
  { eager: true },
)

function isProvider(value: unknown): value is InfraProvider<any, any> {
  return typeof value === 'object'
    && value !== null
    && 'key' in value
    && 'name' in value
    && typeof (value as { create?: unknown }).create === 'function'
}

/** 按 `*Provider` 导出约定收集 infra 目录下全部组件，新增组件无需集中登记 */
export function collectProviders(): InfraProvider<any, any>[] {
  return Object.values(providerModules)
    .flatMap(module => Object.entries(module))
    .filter(([name, value]) => name.endsWith('Provider') && isProvider(value))
    .map(([, value]) => value as InfraProvider<any, any>)
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`连接超时（${PROBE_TIMEOUT_MS}ms）`)),
      PROBE_TIMEOUT_MS,
    )
  })

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

interface ProbeFailure {
  name: string
  error: unknown
}

/**
 * 注册全部组件。
 *
 * - `asyncInit` 由 AwilixManager 按 `asyncInitPriority`（= order）顺序执行：解析实例并把它
 *   固化成同步值，保证 `getXxx()` 在初始化完成后同步返回实例；
 * - `asyncDispose` 的优先级取 `-order`，关闭顺序与创建相反。
 *
 * 注意：生命周期选项必须传给 `asFunction` 的第二个参数，传给 `container.register` 的
 * 第三个参数会被静默丢弃。
 */
function registerProviders(providers: InfraProvider<any, any>[]): void {
  for (const provider of providers) {
    if (overrides.has(provider.key)) {
      container.register(provider.key, asValue(overrides.get(provider.key)))
      initialized.add(provider.key)
      continue
    }

    const order = provider.order ?? 0
    const disposeOptions = provider.dispose
      ? {
          asyncDispose: async (instance: unknown) => {
            const value = await instance
            // 未完成初始化的组件在回滚时被固化为 undefined，这里跳过，避免关闭流程重新创建实例
            if (value === undefined) {
              return
            }
            await provider.dispose!(value)
          },
          asyncDisposePriority: -order,
        }
      : {}

    container.register(provider.key, asFunction(provider.create, {
      lifetime: 'SINGLETON',
      asyncInit: async (instance: unknown, diContainer: AwilixContainer) => {
        const value = await instance
        // 固化为同步值，保证 getXxx() 同步返回；关闭元数据必须一并带上，
        // 否则覆盖注册会丢掉 asyncDispose，manager 在关闭阶段就找不到该组件
        const solidified = {
          ...asValue(value),
          ...disposeOptions,
        }
        diContainer.register(provider.key, solidified)
        initialized.add(provider.key)
      },
      asyncInitPriority: order,
      ...disposeOptions,
    }))
  }
}

/** 并行探活，返回全部失败项（不中断启动），由调用方决定是否回滚 */
async function probeAll(providers: InfraProvider<any, any>[]): Promise<ProbeFailure[]> {
  const results = await Promise.all(providers.map(async (provider): Promise<ProbeFailure | undefined> => {
    if (!provider.probe) {
      logger.info(`${provider.name} 初始化成功`)
      return undefined
    }

    const startedAt = performance.now()

    try {
      await withTimeout(Promise.resolve(provider.probe(
        resolveInfra(provider),
        container.cradle as never,
      )))
      logger.info(`${provider.name} 初始化成功 (${Math.round(performance.now() - startedAt)}ms)`)
      return undefined
    }
    catch (error) {
      logger.error({ err: error }, `${provider.name} 初始化失败`)
      return { name: provider.name, error }
    }
  }))

  return results.filter((failure): failure is ProbeFailure => failure !== undefined)
}

/** 回滚：未完成初始化的组件固化为 undefined，再按逆序释放已创建的实例 */
async function rollback(): Promise<void> {
  for (const provider of registered) {
    if (!initialized.has(provider.key)) {
      container.register(provider.key, asValue(undefined))
    }
  }

  await manager?.executeDispose()
  initialized.clear()
}

/**
 * 按 `order` 升序创建组件并并行探活。
 * 任一组件失败时先关闭已创建的实例，再抛出聚合错误终止启动。
 */
export async function initInfra(providers: InfraProvider<any, any>[]): Promise<void> {
  logger.info('开始初始化基础设施')

  registered = providers
  initialized.clear()
  registerProviders(providers)

  manager = new AwilixManager({
    diContainer: container,
    asyncInit: true,
    asyncDispose: true,
    strictBooleanEnforced: true,
    onDisposeError: (name, error) => {
      logger.warn({ err: error }, `${name} 关闭失败`)
    },
  })

  try {
    await manager.executeInit()
  }
  catch (error) {
    await rollback()
    throw error
  }

  const failures = await probeAll(providers)

  if (failures.length > 0) {
    await rollback()
    throw new AggregateError(
      failures.map(failure => failure.error),
      `基础设施初始化失败：${failures.map(failure => failure.name).join('、')}`,
    )
  }

  logger.info('基础设施初始化完成')
}

/** 按 `order` 逆序关闭，单个组件失败只记录日志，不阻断其余组件 */
export async function disposeInfra(_providers?: InfraProvider<any, any>[]): Promise<void> {
  if (!manager) {
    return
  }

  await manager.executeDispose()
  initialized.clear()
  manager = undefined

  // 关闭后把注册项固化为 undefined，避免后续误用残留实例
  for (const provider of registered) {
    container.register(provider.key, asValue(undefined))
  }

  registered = []
}

/** 取已初始化的实例；未执行 initInfra 时直接报错，避免隐式重复创建 */
export function resolveInfra<T>(provider: InfraProvider<T, any>): T {
  if (!initialized.has(provider.key)) {
    throw new Error(`基础设施尚未初始化：${provider.name}`)
  }

  return container.resolve(provider.key) as T
}

/**
 * 测试替身：在 `initInfra` 之前用固定值替换某个组件。
 * 被替换的组件不会执行 create / probe / dispose。
 */
export function overrideInfra<T>(key: string, value: T): void {
  overrides.set(key, value)
}

/** 清空测试替身，仅用于测试 */
export function clearInfraOverrides(): void {
  overrides.clear()
}

/** 暴露容器供需要请求级作用域的场景使用（`container.createScope()`） */
export function getInfraContainer(): AwilixContainer {
  return container
}
