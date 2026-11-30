import type { CanActivate, ExecutionContext } from '@nestjs/common'
import type { IRequest } from '../interfaces'
import { ForbiddenException, Injectable } from '@nestjs/common'
import { ContextService } from '~server/modules/context'
import { ErrorEnum } from '~server/enums'

/** 密码过期后仍允许访问的接口：获取身份、资料、修改密码、刷新令牌与退出 */
const ALLOWED_PATHS = [
  '/api/auth/logout',
  '/api/auth/refresh',
  '/api/current-user/info',
  '/api/current-user/profile',
  '/api/current-user/update-password',
]

@Injectable()
export class PasswordExpiredGuard implements CanActivate {
  constructor(private contextService: ContextService) {}

  canActivate(context: ExecutionContext) {
    const user = this.contextService.getCurrentUser()

    if (!user?.passwordExpired) {
      return true
    }

    const req = context.switchToHttp().getRequest<IRequest>()
    const path = (req.url ?? '').split('?')[0]

    if (ALLOWED_PATHS.some(allowed => path === allowed || path.startsWith(`${allowed}/`))) {
      return true
    }

    throw new ForbiddenException(ErrorEnum.label(ErrorEnum.PASSWORD_EXPIRED_ERROR))
  }
}
