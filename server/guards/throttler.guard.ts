import type { ExecutionContext } from '@nestjs/common'
import type { ThrottlerLimitDetail, ThrottlerModuleOptions, ThrottlerStorage } from '@nestjs/throttler'
import { HttpException, HttpStatus, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { InjectThrottlerOptions, InjectThrottlerStorage, ThrottlerGuard } from '@nestjs/throttler'
import { ErrorEnum } from '~server/constants'
import { ContextService } from '~server/modules/context'

/**
 * 基于 @nestjs/throttler 的限流守卫
 *
 * 已登录请求按用户 ID 计数，未登录请求沿用库默认的 IP 识别；
 * 超限时统一返回项目约定的 429 结构。
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storageService: ThrottlerStorage,
    reflector: Reflector,
    private contextService: ContextService,
  ) {
    super(options, storageService, reflector)
  }

  protected override async getTracker(req: Record<string, any>): Promise<string> {
    const user = this.contextService.getCurrentUser()

    return user?.id ?? await super.getTracker(req)
  }

  protected override async throwThrottlingException(
    _context: ExecutionContext,
    _throttlerLimitDetail: ThrottlerLimitDetail,
  ): Promise<void> {
    throw new HttpException({
      status: HttpStatus.TOO_MANY_REQUESTS,
      message: ErrorEnum.label(ErrorEnum.REQUEST_TOO_MANY_ERROR),
    }, HttpStatus.TOO_MANY_REQUESTS)
  }
}
