/**
 * 鉴权接口：登录、自助注册、邮箱激活、密码找回与重置，以及令牌刷新和退出。
 */
import type { ForgotPasswordReqDto, LoginReqDto, RegisterReqDto, ResendVerificationReqDto, ResetPasswordReqDto, VerifyEmailReqDto } from '~shared/dtos'
import { Body, Controller, Get, Post, UseInterceptors } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { XltIgnore } from '@xlt-token/nestjs'
import { LoginLogInterceptor } from '~server/interceptors'
import { authLoginOptionsResSchema, authPublicKeyResSchema, authRegisterOptionsResSchema, forgotPasswordReqSchema, forgotPasswordResSchema, loginReqSchema, registerReqSchema, registerResSchema, resendVerificationReqSchema, resendVerificationResSchema, resetPasswordReqSchema, resetPasswordResSchema, verifyEmailReqSchema, verifyEmailResSchema } from '~shared/dtos'
import { AuthService } from './auth.service'

@ApiTags('鉴权接口')
@Controller()
/** 对外暴露登录态相关接口，具体校验与令牌操作委托给 AuthService */
export class AuthController {
  constructor(
    private authService: AuthService,
  ) {}

  @ApiOperation({ summary: '登录' })
  @ApiOkResponse({ description: '请求成功', type: String })
  @XltIgnore()
  @UseInterceptors(LoginLogInterceptor)
  @Post('login')
  async login(@Body({
    schema: loginReqSchema(),
  }) dto: LoginReqDto,
  ) {
    return await this.authService.login(dto)
  }

  @ApiOperation({ summary: '获取注册选项' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: authRegisterOptionsResSchema(),
  })
  @XltIgnore()
  @Get('register-options')
  async getRegisterOptions() {
    return await this.authService.getRegisterOptions()
  }

  @ApiOperation({ summary: '自助注册' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: registerResSchema(),
  })
  @XltIgnore()
  @Throttle({
    default: { limit: 5, ttl: 60_000 },
  })
  @Post('register')
  async register(@Body({
    schema: registerReqSchema(),
  }) dto: RegisterReqDto,
  ) {
    return await this.authService.register(dto)
  }

  @ApiOperation({ summary: '激活邮箱' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: verifyEmailResSchema(),
  })
  @XltIgnore()
  @Throttle({
    default: { limit: 10, ttl: 60_000 },
  })
  @Post('verify-email')
  async verifyEmail(@Body({
    schema: verifyEmailReqSchema(),
  }) dto: VerifyEmailReqDto,
  ) {
    return await this.authService.verifyEmail(dto)
  }

  @ApiOperation({ summary: '重发激活邮件' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: resendVerificationResSchema(),
  })
  @XltIgnore()
  @Throttle({
    default: { limit: 3, ttl: 60_000 },
  })
  @Post('resend-verification')
  async resendVerification(@Body({
    schema: resendVerificationReqSchema(),
  }) dto: ResendVerificationReqDto,
  ) {
    return await this.authService.resendVerification(dto)
  }

  @ApiOperation({ summary: '忘记密码' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: forgotPasswordResSchema(),
  })
  @XltIgnore()
  @Throttle({
    default: { limit: 5, ttl: 60_000 },
  })
  @Post('forgot-password')
  async forgotPassword(@Body({
    schema: forgotPasswordReqSchema(),
  }) dto: ForgotPasswordReqDto,
  ) {
    return await this.authService.forgotPassword(dto)
  }

  @ApiOperation({ summary: '重置密码' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: resetPasswordResSchema(),
  })
  @XltIgnore()
  @Throttle({
    default: { limit: 10, ttl: 60_000 },
  })
  @Post('reset-password')
  async resetPassword(@Body({
    schema: resetPasswordReqSchema(),
  }) dto: ResetPasswordReqDto,
  ) {
    return await this.authService.resetPassword(dto)
  }

  @ApiOperation({ summary: '获取登录选项' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: authLoginOptionsResSchema(),
  })
  @XltIgnore()
  @Get('login-options')
  async getLoginOptions() {
    return await this.authService.getLoginOptions()
  }

  @ApiOperation({ summary: '刷新登录令牌' })
  @ApiOkResponse({ description: '请求成功', type: String })
  @ApiBearerAuth()
  @Post('refresh')
  async refresh() {
    return await this.authService.refresh()
  }

  @ApiOperation({ summary: '获取登录公钥' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: authPublicKeyResSchema(),
  })
  @XltIgnore()
  @Get('public-key')
  getPublicKey() {
    return this.authService.getPublicKey()
  }

  @ApiOperation({ summary: '退出' })
  @ApiOkResponse({ description: '请求成功' })
  @ApiBearerAuth()
  @Post('logout')
  async logout() {
    return await this.authService.logout()
  }
}
