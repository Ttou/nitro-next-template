import type { AwilixContainer } from 'awilix'
import type { Component, ComponentClass } from './component'
import { createContainer } from 'awilix'
import { HTTPError } from 'nitro/h3'

/**
 * 容器状态机。
 *
 * - `idle`：尚未调用 `initContainer`；
 * - `initializing`：`executeInit` 执行中。此时禁止 `resolve`：`static order` 只保证组件按序初始化，
 *   初始化期间解析更高 `order` 的组件会拿到尚未就绪的实例；
 * - `ready`：全部组件已完成初始化与探活；
 * - `disposing` / `disposed`：关闭中与已关闭。此时 `resolve` 直接返回 503，
 *   避免在途请求继续拿到正在释放的连接。
 */
export type ContainerState = 'idle' | 'initializing' | 'ready' | 'disposing' | 'disposed'

/**
 * 容器：PROXY 注入模式，依赖按解构属性名解析。
 *
 * 必须用 PROXY：CLASSIC 模式靠解析构造函数参数名，压缩后参数名丢失会导致解析失败。
 *
 * 本模块只持有容器与注册表，**不引用任何组件模块**，因此组件可以安全地
 * `import { resolve } from '~server/container/registry'`。组件收集（`import.meta.glob`）
 * 放在 `index.ts`：若组件模块与 glob 同处一个文件，两者互相 import 会形成循环依赖，
 * 打包器求值顺序一旦变化就会在模块顶层拿到未初始化的绑定。
 */
export const container: AwilixContainer = createContainer({ injectionMode: 'PROXY' })

/** 已完成初始化的注册名：只有这些实例可以被 resolve */
export const initialized = new Set<string>()

/** 测试替身：init 之前用固定值覆盖某个组件 */
export const overrides = new Map<string, unknown>()

/** 当前容器状态，由 `index.ts` 的 init / rollback / dispose 推进 */
export const state: { current: ContainerState } = { current: 'idle' }

/** 取已初始化的组件实例；未执行 initContainer 时直接报错，避免隐式重复构造 */
export function resolve<T extends Component<any>>(Type: ComponentClass<T>): T {
  if (state.current === 'disposing' || state.current === 'disposed') {
    throw new HTTPError({
      status: 503,
      message: '服务正在关闭，请稍后重试',
    })
  }

  if (state.current === 'initializing') {
    throw new Error(`组件不能在容器初始化期间解析（static order 只保证初始化顺序）：${Type.key}`)
  }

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
