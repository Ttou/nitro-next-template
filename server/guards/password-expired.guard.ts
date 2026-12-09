import type { CanActivate, ExecutionContext } from '@nestjs/common'
import type { IRequest } from '../interfaces'
import { ForbiddenException, Injectable } from '@nestjs/common'
import { ErrorEnum } from '~server/constants'
import { ContextService } from '~server/modules/context'

/** 密码过期后仍允许访问的接口：获取身份、资料、修改密码、刷新令牌与退出 */
const ALLOWED_PATHS = [
  '/api/auth/logout',
  '/api/auth/refresh',
  '/api/current-user/info',
  '/api/current-user/profile',
  '/api/current-user/update-password',
]

/**
 * 密码过期拦截
 *
 * 过期用户仍可登录，但除白名单接口外一律拒绝，前端据此强制跳转改密页。
 */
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
