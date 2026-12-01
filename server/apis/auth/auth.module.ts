/**
 * 鉴权模块：注册 AuthService 与鉴权控制器。
 */
import { Module } from '@nestjs/common'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'

@Module({
  controllers: [AuthController],
  providers: [AuthService],
})
/** 提供登录、注册、邮箱激活与密码重置能力 */
export class AuthModule {}
