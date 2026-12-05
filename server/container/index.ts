import type { ComponentClass } from './component'
import { asClass, asValue } from 'awilix'
import { AwilixManager } from 'awilix-manager'
import { createLogger } from '~server/lib/logger'
import { Component } from './component'
import { container, initialized, overrides, state } from './registry'

/**
 * 组件侧只依赖 `registry`（不含 glob），从根上断开「组件模块 ↔ 容器入口」的循环依赖；
 * 这里继续 re-export，路由与插件等非组件模块仍从 `~server/container` 引入。
 */
export { clearComponentOverrides, getContainer, overrideComponent, resolve } from './registry'

const logger = createLogger('container')

/** 单个组件探活超时，避免连接异常时启动一直挂起 */
const PROBE_TIMEOUT_MS = 5_000

/** 单个组件初始化超时：连接异常时快速失败并回滚，而不是让启动永久挂起 */
const INIT_TIMEOUT_MS = 30_000

/**
 * 释放优先级系数。
 *
 * awilix-manager 按 `asyncDisposePriority` **升序**释放（`sortByPriority` 比较 `priority1 - priority2`），
 * 取 `-order` 才能让高 order（后初始化）的组件先释放，底层连接最后关闭。
 * awilix-manager 已精确锁定版本；升级前需重新确认该排序方向，`assertLifecycleOptions` 只能拦住
 * 「选项没落到注册项上」，拦不住上游改排序方向。
 */
const DISPOSE_PRIORITY_FACTOR = -1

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

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${label}超时（${timeoutMs}ms）`)),
      timeoutMs,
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
 * - `asyncInit` 由 AwilixManager 按 `asyncInitPriority`（= order）顺序执行。统一注册成包装函数：
 *   既保证启动期完成构造（`resolve` 是同步的，实例必须在启动期就绪），也给每个组件单独加超时，
 *   任一组件的 `asyncInit` 挂住时能快速失败并回滚，而不是让整个启动永久挂起；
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
      asyncInit: async (instance: unknown) => {
        await withTimeout(
          Promise.resolve((instance as Component).asyncInit()),
          INIT_TIMEOUT_MS,
          `${Type.key} 初始化`,
        )
      },
      asyncInitPriority: order,
      ...(overridesHook(Type, 'dispose')
        ? {
            asyncDispose: async (instance: unknown) => {
              if (!instance) {
                return
              }
              await (instance as Component).dispose()
            },
            asyncDisposePriority: DISPOSE_PRIORITY_FACTOR * order,
          }
        : {}),
    }))
  }
}

/**
 * 校验生命周期选项确实落到了注册项上。
 *
 * 选项只在 `asClass` 的第二个参数里生效，写错位置会被 awilix 静默丢弃。优先级一旦缺失，
 * awilix-manager 会退回默认值 1，初始化顺序变成「按 key 字母序」、释放顺序不再与初始化相反，
 * 表现为 worker 可能在数据库连接关闭之后才释放。这类问题只在关闭期暴露，必须在启动期拦住。
 */
function assertLifecycleOptions(list: ComponentClass[]): void {
  for (const Type of list) {
    if (overrides.has(Type.key)) {
      continue
    }

    const registration = container.registrations[Type.key]
    const order = Type.order ?? 0

    if (!registration) {
      throw new Error(`组件 ${Type.key} 未注册成功`)
    }

    if (registration.asyncInitPriority !== order) {
      throw new Error(`组件 ${Type.key} 的 asyncInitPriority 未生效（期望 ${order}）`)
    }

    if (!overridesHook(Type, 'dispose')) {
      continue
    }

    if (!registration.asyncDispose) {
      throw new Error(`组件 ${Type.key} 覆盖了 dispose 但未注册 asyncDispose`)
    }

    if (registration.asyncDisposePriority !== DISPOSE_PRIORITY_FACTOR * order) {
      throw new Error(`组件 ${Type.key} 的 asyncDisposePriority 未生效（期望 ${DISPOSE_PRIORITY_FACTOR * order}）`)
    }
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
      await withTimeout(
        Promise.resolve((container.resolve(Type.key) as Component).probe()),
        PROBE_TIMEOUT_MS,
        `${Type.key} 探活`,
      )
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

/** 把全部注册项固化为 undefined 并清空实例缓存，避免释放后误用残留实例 */
function freezeRegistrations(): void {
  for (const Type of components) {
    container.register(Type.key, asValue(undefined))
  }

  // SINGLETON 命中缓存时直接返回旧实例，不校验 resolver 是否已变更；不清空会让下一次
  // initContainer 拿到上一代已释放的实例。
  container.cache.clear()
}

/**
 * 回滚：释放已构造的实例，再把全部注册项固化为 undefined。
 *
 * 只冻结「从未被构造过」的组件。awilix-manager 的 `asyncDispose` 会先按
 * `description.asyncDispose` 过滤注册项：一旦把已构造组件的注册项换成 `asValue(undefined)`，
 * 释放会被整体跳过，已建立的连接池 / Redis / 队列全部泄漏，进程既不退出也不释放。
 * `container.cache` 以注册名为键记录 SINGLETON 实例，用它判断组件是否被构造过。
 */
async function rollback(): Promise<void> {
  for (const Type of components) {
    if (!container.cache.has(Type.key)) {
      container.register(Type.key, asValue(undefined))
    }
  }

  await manager?.executeDispose()

  manager = undefined
  initialized.clear()
  freezeRegistrations()
  components = []
  state.current = 'idle'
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
  container.cache.clear()
  registerComponents(components)
  assertLifecycleOptions(components)

  manager = new AwilixManager({
    diContainer: container,
    asyncInit: true,
    asyncDispose: true,
    strictBooleanEnforced: true,
    onDisposeError: (name, error) => {
      logger.warn({ err: error }, `${name} 关闭失败`)
    },
  })

  state.current = 'initializing'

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

  // 初始化完成即视为可解析：探活阶段允许组件之间互相 resolve
  state.current = 'ready'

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

  // 先切状态再释放：关闭期间新进来的请求立刻拿到 503，而不是继续使用正在关闭的连接
  state.current = 'disposing'

  try {
    await manager.executeDispose()
  }
  finally {
    initialized.clear()
    manager = undefined
    freezeRegistrations()
    components = []
    state.current = 'disposed'
  }
}
