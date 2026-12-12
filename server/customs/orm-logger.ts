import type { LogContext, LoggerNamespace } from '@mikro-orm/core'
import { DefaultLogger } from '@mikro-orm/core'
import { MikroOrmModule } from '@mikro-orm/nestjs'
import { Logger } from '@nestjs/common'

/**
 * 把 MikroORM 的 SQL 日志接入 Nest Logger，并附带 namespace 便于区分查询/建表等类别。
 *
 * 查询日志走 debug 级别：工作流调度器每秒轮询任务表，按 INFO 输出会把控制台刷满；
 * 需要排查 SQL 时用 `LOG_LEVEL=debug` 启动即可看到。
 */
export class CustomOrmLogger extends DefaultLogger {
  private readonly logger = new Logger(MikroOrmModule.name)

  override log(namespace: LoggerNamespace, message: string, _context?: LogContext) {
    if (namespace === 'query' || namespace === 'query-params') {
      this.logger.debug(message, { namespace })
      return
    }

    this.logger.log(message, { namespace })
  }

  override error(namespace: LoggerNamespace, message: string, _context?: LogContext) {
    this.logger.error(message, { namespace })
  }

  override warn(namespace: LoggerNamespace, message: string, _context?: LogContext) {
    this.logger.warn(message, { namespace })
  }
}
