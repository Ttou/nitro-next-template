import type { Logger } from 'pino'
import type { LoggerService } from '../core/logger'

/**
 * 容器组件基类
 *
 * 所有注册进容器的组件都必须继承本类，它同时提供三件事：
 *
 * 1. **依赖注入入口**：awilix 的 PROXY 模式以 `new Type(cradle)` 构造组件，
 *    基类构造器统一接收 cradle 并存到 `this.deps`，子类无需再写构造函数。
 *    依赖类型通过泛型声明，注入的属性名必须与被依赖组件的 `static key` 一致。
 * 2. **生命周期钩子**：只有 `asyncInit` / `dispose` 两个，均由 awilix-manager 托管
 *    （`asyncInit` / `asyncDispose`），都有默认空实现，子类按需覆盖。
 *    **不要在组件上新增生命周期方法**：awilix-manager 只识别 `init` / `dispose` /
 *    `asyncInit` / `asyncDispose` 四个选项，自造钩子不会被调度。
 *    需要「启动自检」的组件把检查放在 `asyncInit` 末尾（失败即回滚）；
 *    运行期就绪检查统一走 `server/container/health.ts`。
 * 3. **注册元数据**：`static key`（注册名，也是注入属性名）与 `static order`
 *    （初始化顺序，越小越先初始化、越晚释放）。
 *
 * **`order` 只约束初始化与释放顺序，不约束运行期依赖。** 组件之间有两种引用方式：
 *
 * - 构造注入（`this.deps`）：依赖必须在 `asyncInit` 之前就绪，因此被依赖组件的 `order`
 *   必须更小，否则它的 `asyncInit` 还没跑完；
 * - 运行期 `resolve(X)`：只允许在请求 / 任务执行期调用，此时容器已全部初始化，与 `order` 无关。
 *   但**禁止**在模块顶层或 `asyncInit` 中调用 —— 容器在初始化期间会直接抛错。
 *
 * `key` 缺失或重复无法在编译期拦住（TS 不支持抽象静态成员），
 * 由容器在启动期校验并报出具体文件。
 */
export abstract class Component<Deps = Record<string, never>> {
  /** 容器注册名，同时是其他组件注入时用的属性名 */
  static readonly key: string

  /** 初始化顺序，越小越先初始化、越晚释放 */
  static readonly order: number = 0

  /** 注入的依赖，属性名对应被依赖组件的 `static key` */
  protected readonly deps: Deps

  /** 组件专属子 logger，首次访问时按 `static key` 创建并缓存 */
  #logger?: Logger

  constructor(deps: Deps) {
    this.deps = deps
  }

  /**
   * 组件专属 logger：context 取 `static key`，每个组件一个实例。
   *
   * 走 cradle（`this.deps.logger`）而不是 `resolve()`：`resolve` 在初始化期间会直接抛错，
   * 而本方法需要在 `asyncInit` 里可用。`LoggerService` 的 order 为 0，满足依赖顺序契约。
   */
  protected get logger(): Logger {
    this.#logger ??= (this.deps as unknown as { logger: LoggerService }).logger.for((this.constructor as unknown as { key: string }).key)

    return this.#logger
  }

  /**
   * 异步初始化：连接、加载配置等异步工作放这里。
   * 依赖已在构造期注入，因此可以安全读取 `this.deps`。
   *
   * `signal` 在初始化超时时被中止：超出该时刻仍在建立连接的组件应先关闭已创建的
   * 资源再退出，避免回滚释放之后才连上、把连接泄漏在进程里。
   */
  asyncInit(_signal?: AbortSignal): void | Promise<void> {}

  /** 释放资源：关闭期按 `order` 逆序执行，单个失败不阻断其余组件 */
  dispose(): void | Promise<void> {}
}

/** 组件构造器类型：`resolve` 与注册都以此为参数 */
export interface IComponentClass<T extends Component<any> = Component<any>> {
  new (deps: any): T
  readonly key: string
  readonly order?: number
}
