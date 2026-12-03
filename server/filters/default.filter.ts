import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common'
import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common'
import { HttpAdapterHost } from '@nestjs/core'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ErrorEnum } from '~server/enums'

/**
 * 非 HttpException 的异常（如 Node 的 SystemError）可能带 status/message
 */
interface ErrorLike {
  status?: number
  message?: string
}

/**
 * 默认错误处理
 */
@Catch()
export class DefaultFilter implements ExceptionFilter {
  private readonly logger = new Logger(DefaultFilter.name)

  constructor(
    private httpAdapterHost: HttpAdapterHost,
  ) {}

  async catch(exception: unknown, host: ArgumentsHost) {
    const { httpAdapter } = this.httpAdapterHost
    const ctx = host.switchToHttp()

    // 唯一索引冲突由并发写入触发，属于可预期的业务错误，转成 400 并返回业务提示
    const uniqueMessage = getUniqueConstraintMessage(exception)
    const status = uniqueMessage
      ? HttpStatus.BAD_REQUEST
      : this.getStatus(exception)

    if (uniqueMessage) {
      this.logger.warn(uniqueMessage)
    }
    else if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(exception)
    }
    else {
      // 4xx 是可预期的业务结果（未登录、参数错误等），只记消息，不占 error 面板
      this.logger.warn(this.getMessage(exception))
    }

    // 当 HttpException 携带结构化响应体时（如 @nestjs/terminus 的健康检查结果），
    // 直接返回该响应体，避免被统一包装为 { status, message } 而丢失健康检查详情。
    const response = exception instanceof HttpException
      ? exception.getResponse()
      : null

    const body = response !== null && typeof response === 'object'
      ? response
      : {
          status,
          message: uniqueMessage ?? this.getMessage(exception),
        }

    httpAdapter.reply(ctx.getResponse(), body, status)
  }

  private getStatus(exception: unknown) {
    if (exception instanceof HttpException) {
      return exception.getStatus()
    }
    return (exception as ErrorLike | undefined)?.status || HttpStatus.INTERNAL_SERVER_ERROR
  }

  private getMessage(exception: unknown) {
    if (exception instanceof HttpException) {
      return exception.message
    }
    return (exception as ErrorLike | undefined)?.message || ErrorEnum.label(ErrorEnum.INTERNAL_SERVER_ERROR)
  }
}
