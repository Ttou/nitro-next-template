import type { AwilixContainer } from 'awilix'
import type { ComponentClass } from './component'
import { asClass, asValue, createContainer } from 'awilix'
import { AwilixManager } from 'awilix-manager'
import { createLogger } from '~server/lib/logger'
import { Component } from './component'

const logger = createLogger('container')

/** 单个组件探活超时，避免连接异常时启动一直挂起 */
const PROBE_TIMEOUT_MS = 5_000

/**
 * 容器：PROXY 注入模式，依赖按解构属性名解析。
 *
 * 必须用 PROXY：CLASSIC 模式靠解析构造函数参数名，压缩后参数名丢失会导致解析失败。
 */
const container = createContainer({ injectionMode: 'PROXY' })

/** 已完成初始化的注册名：只有这些实例可以被 resolve */
const initialized = new Set<string>()

/** 测试替身：init 之前用固定值覆盖某个组件 */
const overrides = new Map<string, unknown>()

let manager: AwilixManager | undefined
let components: ComponentClass[] = []

const componentModules = import.meta.glob<Record<string, unknown>>(
  ['./infra/*.ts', './modules/**/*.ts'],
  { eager: true },
)

/** 只有继承自 Component 的导出才是组件，函数与常量导出（getter、纯工具）不参与注册 */
function isComponentClass(value: unknown): value is ComponentClass {
  return typeof value === 'function' && value.prototype instanceof Component
}

/**
 * 按导出约定收集 container 目录下的全部组件，新增组件无需集中登记。
 * 同 order 时按 key 排序，保证注册顺序稳定。
 */
export function collectComponents(): ComponentClass[] {
  const collected: ComponentClass[] = []

  for (const module of Object.values(componentModules)) {
    for (const value of Object.values(module)) {
      if (isComponentClass(value)) {
        collected.push(value)
      }
    }
  }

  return collected.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.key.localeCompare(b.key))
}

/**
 * 启动期校验组件元数据。
 *
 * TS 不支持抽象静态成员，`static key` 缺失在编译期拦不住；重复 key 会被 awilix
 * 静默覆盖（后注册者胜），两者都必须在这里显式失败，并报出具体文件便于定位。
 */
function assertValidComponents(list: ComponentClass[]): void {
  const keyToFile = new Map<string, string>()

  for (const [file, module] of Object.entries(componentModules)) {
    for (const value of Object.values(module)) {
      if (!isComponentClass(value)) {
        continue
      }

      const { key, order } = value

      if (typeof key !== 'string' || key.length === 0) {
        throw new Error(`组件缺少 static key：${file}`)
      }

      if (typeof order !== 'number' || !Number.isFinite(order)) {
        throw new TypeError(`组件 ${key} 的 static order 必须是非负数字：${file}`)
      }

      const duplicated = keyToFile.get(key)

      if (duplicated) {
        throw new Error(`组件 key 重复：${key}（${duplicated} 与 ${file}）`)
      }

      keyToFile.set(key, file)
    }
  }

  if (list.length === 0) {
    throw new Error('未收集到任何组件，请检查 container 目录的 glob 约定')
  }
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
  key: string
  error: unknown
}

/** 子类是否覆盖了基类的生命周期钩子：未覆盖时按「无此生命周期」处理 */
function overridesHook(Type: ComponentClass, hook: 'asyncInit' | 'probe' | 'dispose'): boolean {
  return Type.prototype[hook] !== Component.prototype[hook]
}

/**
 * 注册全部组件。
 *
 * - `asyncInit` 由 AwilixManager 按 `asyncInitPriority`（= order）顺序执行；
 *   基类已提供空实现，因此所有组件统一注册 `asyncInit: true`，确保启动期完成构造
 *   （`resolve` 是同步的，实例必须在启动期就绪）；
 * - `asyncDispose` 的优先级取 `-order`，关闭顺序与初始化相反，只给覆盖了
 *   `dispose` 的组件注册；
 * - 关闭时若实例不存在（回滚场景）直接跳过，避免重新构造。
 *
 * 注意：生命周期选项必须传给 `asClass` 的第二个参数，传给 `container.register`
 * 的第三个参数会被静默丢弃。
 */
function registerComponents(list: ComponentClass[]): void {
  for (const Type of list) {
    if (overrides.has(Type.key)) {
      container.register(Type.key, asValue(overrides.get(Type.key)))
      initialized.add(Type.key)
      continue
    }

    const order = Type.order ?? 0

    container.register(Type.key, asClass(Type, {
      lifetime: 'SINGLETON',
      asyncInit: true,
      asyncInitPriority: order,
      ...(overridesHook(Type, 'dispose')
        ? {
            asyncDispose: async (instance: unknown) => {
              if (!instance) {
                return
              }
              await (instance as Component).dispose()
            },
            asyncDisposePriority: -order,
          }
        : {}),
    }))
  }
}

/** 并行探活，返回全部失败项（不中断启动），由调用方决定是否回滚 */
async function probeAll(list: ComponentClass[]): Promise<ProbeFailure[]> {
  const results = await Promise.all(list.map(async (Type): Promise<ProbeFailure | undefined> => {
    if (!overridesHook(Type, 'probe')) {
      logger.info(`${Type.key} 初始化成功`)
      return undefined
    }

    const startedAt = performance.now()

    try {
      await withTimeout(Promise.resolve(
        (container.resolve(Type.key) as Component).probe(),
      ))
      logger.info(`${Type.key} 初始化成功 (${Math.round(performance.now() - startedAt)}ms)`)
      return undefined
    }
    catch (error) {
      logger.error({ err: error }, `${Type.key} 初始化失败`)
      return { key: Type.key, error }
    }
  }))

  return results.filter((failure): failure is ProbeFailure => failure !== undefined)
}

/** 回滚：未完成初始化的组件固化为 undefined，再按逆序释放已初始化的实例 */
async function rollback(): Promise<void> {
  for (const Type of components) {
    if (!initialized.has(Type.key)) {
      container.register(Type.key, asValue(undefined))
    }
  }

  await manager?.executeDispose()
  initialized.clear()
}

/**
 * 按 `order` 升序初始化组件并并行探活。
 * 任一组件失败时先释放已初始化的实例，再抛出聚合错误终止启动。
 */
export async function initContainer(): Promise<void> {
  logger.info('开始初始化容器')

  components = collectComponents()
  assertValidComponents(components)
  initialized.clear()
  registerComponents(components)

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
    for (const Type of components) {
      initialized.add(Type.key)
    }
  }
  catch (error) {
    await rollback()
    throw error
  }

  const failures = await probeAll(components)

  if (failures.length > 0) {
    await rollback()
    throw new AggregateError(
      failures.map(failure => failure.error),
      `容器初始化失败：${failures.map(failure => failure.key).join('、')}`,
    )
  }

  logger.info('容器初始化完成')
}

/** 按 `order` 逆序释放，单个组件失败只记录日志，不阻断其余组件 */
export async function disposeContainer(): Promise<void> {
  if (!manager) {
    return
  }

  await manager.executeDispose()
  initialized.clear()
  manager = undefined

  // 释放后把注册项固化为 undefined，避免后续误用残留实例
  for (const Type of components) {
    container.register(Type.key, asValue(undefined))
  }

  components = []
}

/** 取已初始化的组件实例；未执行 initContainer 时直接报错，避免隐式重复构造 */
export function resolve<T extends Component<any>>(Type: ComponentClass<T>): T {
  if (!initialized.has(Type.key)) {
    throw new Error(`组件尚未初始化：${Type.key}`)
  }

  return container.resolve(Type.key) as T
}

/**
 * 测试替身：在 `initContainer` 之前用固定值替换某个组件。
 * 被替换的组件不会执行 asyncInit / probe / dispose。
 */
export function overrideComponent<T>(key: string, value: T): void {
  overrides.set(key, value)
}

/** 清空测试替身，仅用于测试 */
export function clearComponentOverrides(): void {
  overrides.clear()
}

/** 暴露容器供需要请求级作用域的场景使用（`container.createScope()`） */
export function getContainer(): AwilixContainer {
  return container
}
