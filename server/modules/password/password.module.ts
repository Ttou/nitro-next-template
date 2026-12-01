import { Global, Module } from '@nestjs/common'
import { PasswordPolicyService } from './password-policy.service'

/**
 * 全局密码策略模块，向登录、改密等流程提供统一策略校验
 */
@Global()
@Module({
  providers: [PasswordPolicyService],
  exports: [PasswordPolicyService],
})
export class PasswordModule {}
