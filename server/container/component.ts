/**
 * 容器组件基类
 *
 * 所有注册进容器的组件都必须继承本类，它同时提供三件事：
 *
 * 1. **依赖注入入口**：awilix 的 PROXY 模式以 `new Type(cradle)` 构造组件，
 *    基类构造器统一接收 cradle 并存到 `this.deps`，子类无需再写构造函数。
 *    依赖类型通过泛型声明，注入的属性名必须与被依赖组件的 `static key` 一致。
 * 2. **生命周期钩子**：`asyncInit` / `probe` / `dispose` 都有默认空实现，
 *    子类按需覆盖；容器通过「是否覆盖了基类实现」判断要不要注册对应生命周期。
 * 3. **注册元数据**：`static key`（注册名，也是注入属性名）与 `static order`
 *    （初始化顺序，越小越先初始化、越晚释放）。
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

  constructor(deps: Deps) {
    this.deps = deps
  }

  /**
   * 异步初始化：连接、加载配置等异步工作放这里。
   * 依赖已在构造期注入，因此可以安全读取 `this.deps`。
   */
  asyncInit(): void | Promise<void> {}

  /** 探活：启动期并行执行，失败会中止启动 */
  probe(): void | Promise<unknown> {}

  /** 释放资源：关闭期按 `order` 逆序执行，单个失败不阻断其余组件 */
  dispose(): void | Promise<void> {}
}

/** 组件构造器类型：`resolve` 与注册都以此为参数 */
export interface ComponentClass<T extends Component<any> = Component<any>> {
  new (deps: any): T
  readonly key: string
  readonly order?: number
}
