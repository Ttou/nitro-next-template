import type { StpInterface } from '@xlt-token/core'
import { forwardRef, Inject, Injectable } from '@nestjs/common'
import { ContextService } from '~server/modules/context'

/**
 * Xlt Token 权限接口实现：权限与角色均取当前请求上下文中的用户快照，
 * 不再按 loginId 回查数据库，保证与本次请求的鉴权结果一致。
 */
@Injectable()
export class CustomXltStp implements StpInterface {
  constructor(
    @Inject(forwardRef(() => ContextService)) private contextService: ContextService,
  ) {}

  async getPermissionList(_loginId: string) {
    const user = this.contextService.getCurrentUser()
    return user.permissions
  }

  async getRoleList(_loginId: string) {
    const user = this.contextService.getCurrentUser()
    return user.roles
  }
}
