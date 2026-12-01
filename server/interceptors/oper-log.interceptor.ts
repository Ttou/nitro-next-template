import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common'
import type { Queue } from 'bullmq'
import type { OperLogQueueData } from '~server/modules/queues'
import type { IRequest, IResponse } from '../interfaces'
import type { OperLogMetadata } from './oper-log.decorator'
import { InjectQueue } from '@nestjs/bullmq'
import { Injectable, Logger } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { throwError } from 'rxjs'
import { catchError, tap } from 'rxjs/operators'
import { ContextService } from '~server/modules/context'
import { QueueNameEnum } from '~server/modules/queues'
import { OPER_LOG_METADATA_KEY } from './oper-log.decorator'

/** 命中即视为敏感字段，其值在日志中替换为掩码 */
const SENSITIVE_KEY_PATTERN = /password|token|secret|credential/i
/** 请求体序列化后的最大保留长度（字符），超出部分截断 */
const MAX_PARAM_LENGTH = 2000

/** 请求体脱敏并截断，避免把密码、密钥写入日志 */
function serializeParams(body: unknown) {
  if (body === undefined || body === null) {
    return undefined
  }

  try {
    const text = JSON.stringify(body, (key, value) => SENSITIVE_KEY_PATTERN.test(key)
      ? '******'
      : value)

    if (!text) {
      return undefined
    }

    return text.length > MAX_PARAM_LENGTH
      ? `${text.slice(0, MAX_PARAM_LENGTH)}...(truncated)`
      : text
  }
  catch {
    return undefined
  }
}

/**
 * 操作日志拦截器：仅处理标注了 `@OperLog` 的接口，记录操作人、入参与耗时后异步入队。
 *
 * 请求体会先脱敏（密码、token 等）并截断，避免敏感信息落库；入队失败只记录错误，
 * 不影响业务响应。
 */
@Injectable()
export class OperLogInterceptor implements NestInterceptor {
  private readonly logger = new Logger(OperLogInterceptor.name)

  constructor(
    private readonly reflector: Reflector,
    private readonly contextService: ContextService,
    @InjectQueue(QueueNameEnum.OPER_LOG) private operLogQueue: Queue<OperLogQueueData>,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const metadata = this.reflector.get<OperLogMetadata | undefined>(OPER_LOG_METADATA_KEY, context.getHandler())

    if (!metadata) {
      return next.handle()
    }

    const req = context.switchToHttp().getRequest<IRequest>()
    const res = context.switchToHttp().getResponse<IResponse>()
    const operateTime = new Date()

    const params: Omit<OperLogQueueData, 'status' | 'errorMsg' | 'costTime'> = {
      title: metadata.title,
      businessType: metadata.businessType,
      method: `${context.getClass().name}.${context.getHandler().name}`,
      requestMethod: req.method ?? '',
      operName: this.contextService.getCurrentUser()?.userName ?? '',
      operUrl: req.url ?? '',
      operIp: req.ip!,
      operParam: serializeParams(req.body),
      operateTime,
    }

    // 入队失败不影响业务响应，但必须消费掉 Promise，避免 unhandled rejection
    const enqueue = (data: Pick<OperLogQueueData, 'status' | 'errorMsg' | 'costTime'>) => {
      this.operLogQueue
        .add('oper-log', {
          ...params,
          ...data,
        })
        .catch(error => this.logger.error(error))
    }

    return next.handle().pipe(
      tap(() => {
        enqueue({
          status: res.statusCode,
          costTime: Date.now() - operateTime.getTime(),
        })
      }),
      catchError((err) => {
        enqueue({
          status: err.status ?? 500,
          errorMsg: err.message,
          costTime: Date.now() - operateTime.getTime(),
        })

        return throwError(() => err)
      }),
    )
  }
}
