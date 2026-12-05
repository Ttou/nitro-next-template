import type { Logger } from 'pino'
import { logger as rootLogger } from '~server/lib/logger'
import { Component } from '../container/component'

/**
 * 日志组件
 *
 * pino 根实例是进程级单例，这里把它纳入容器：
 * - 组件通过基类的 `this.logger` 拿到以 `static key` 为 context 的子 logger；
 * - 非组件模块（中间件 / 路由 / 工具）用 `resolve(LoggerService).for('name')`；
 * - `for()` 每次返回一个新的子 logger，不同组件、不同模块互不共享 context。
 *
 * 不依赖 config：日志要覆盖 config 自身的初始化过程，order 必须最靠前。
 */
export class LoggerService extends Component {
  static override readonly key = 'logger'
  static override readonly order = 0

  /** 根 logger：需要最原始实例（如容器引导）时使用 */
  get root(): Logger {
    return rootLogger
  }

  /** 创建带 context 的新子 logger；同一 context 多次调用会得到不同实例 */
  for(context: string): Logger {
    return rootLogger.child({ context })
  }
}
