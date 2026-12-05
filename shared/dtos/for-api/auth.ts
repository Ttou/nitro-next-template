/**
 * 认证接口的请求 / 响应 DTO：登录、注册、邮箱激活、公钥获取与找回 / 重置密码。
 */
import { z } from 'zod'
import { emailText, optionalText, passwordText, requiredText } from '~shared/dtos/zod'
import { defineSchema, lazySchema } from '~shared/utils'

/**
 * 登录请求传输对象
 *
 * 验证码在配置关闭时可不传，是否校验由服务端决定
 */
export const loginReqSchema = lazySchema(() => defineSchema(z.object({
  userName: requiredText('账号不能为空').describe('账号'),
  password: requiredText('密码不能为空').describe('密码（RSA-OAEP 加密后的 Base64 密文）'),
  captchaId: optionalText('验证码编号不能为空').describe('验证码编号'),
  captchaValue: optionalText('验证码值不能为空').describe('验证码值'),
}), { id: 'LoginReqDto' }))

export type LoginReqDto = z.infer<ReturnType<typeof loginReqSchema>>

/**
 * 注册选项响应传输对象
 */
export const authRegisterOptionsResSchema = lazySchema(() => defineSchema(z.object({
  enabled: z.boolean().describe('是否开启自助注册'),
  captchaEnabled: z.boolean().describe('是否启用注册验证码'),
}), { id: 'AuthRegisterOptionsResDto' }))

export type AuthRegisterOptionsResDto = z.infer<ReturnType<typeof authRegisterOptionsResSchema>>

/**
 * 自助注册请求传输对象
 *
 * 密码沿用登录的 RSA 加密方式，服务端解密后再校验强度；
 * 验证码在配置关闭时可不传，是否校验由服务端决定。
 */
export const registerReqSchema = lazySchema(() => defineSchema(z.object({
  userName: requiredText('账号不能为空').describe('账号'),
  nickName: requiredText('昵称不能为空').describe('昵称'),
  email: emailText('邮箱格式不正确').describe('邮箱'),
  password: requiredText('密码不能为空').describe('密码（RSA-OAEP 加密后的 Base64 密文）'),
  captchaId: optionalText('验证码编号不能为空').describe('验证码编号'),
  captchaValue: optionalText('验证码值不能为空').describe('验证码值'),
}), { id: 'RegisterReqDto' }))

export type RegisterReqDto = z.infer<ReturnType<typeof registerReqSchema>>

/**
 * 自助注册响应传输对象
 */
export const registerResSchema = lazySchema(() => defineSchema(z.object({
  message: z.string().describe('提示信息'),
}), { id: 'RegisterResDto' }))

export type RegisterResDto = z.infer<ReturnType<typeof registerResSchema>>

/**
 * 邮箱激活请求传输对象
 */
export const verifyEmailReqSchema = lazySchema(() => defineSchema(z.object({
  token: requiredText('激活令牌不能为空').describe('激活令牌'),
}), { id: 'VerifyEmailReqDto' }))

export type VerifyEmailReqDto = z.infer<ReturnType<typeof verifyEmailReqSchema>>

/**
 * 邮箱激活响应传输对象
 */
export const verifyEmailResSchema = lazySchema(() => defineSchema(z.object({
  message: z.string().describe('提示信息'),
}), { id: 'VerifyEmailResDto' }))

export type VerifyEmailResDto = z.infer<ReturnType<typeof verifyEmailResSchema>>

/**
 * 重发激活邮件请求传输对象
 */
export const resendVerificationReqSchema = lazySchema(() => defineSchema(z.object({
  email: emailText('邮箱格式不正确').describe('注册邮箱'),
}), { id: 'ResendVerificationReqDto' }))

export type ResendVerificationReqDto = z.infer<ReturnType<typeof resendVerificationReqSchema>>

/**
 * 重发激活邮件响应传输对象
 */
export const resendVerificationResSchema = lazySchema(() => defineSchema(z.object({
  message: z.string().describe('提示信息'),
}), { id: 'ResendVerificationResDto' }))

export type ResendVerificationResDto = z.infer<ReturnType<typeof resendVerificationResSchema>>

/**
 * 登录公钥响应传输对象
 */
export const authPublicKeyResSchema = lazySchema(() => defineSchema(z.object({
  algorithm: z.string().describe('加密算法').meta({ example: 'RSA-OAEP-256' }),
  publicKey: z.string().describe('公钥（SPKI DER 的 Base64）').meta({ example: '' }),
}), { id: 'AuthPublicKeyResDto' }))

export type AuthPublicKeyResDto = z.infer<ReturnType<typeof authPublicKeyResSchema>>

/**
 * 登录选项响应传输对象
 */
export const authLoginOptionsResSchema = lazySchema(() => defineSchema(z.object({
  captchaEnabled: z.boolean().describe('是否启用登录验证码'),
}), { id: 'AuthLoginOptionsResDto' }))

export type AuthLoginOptionsResDto = z.infer<ReturnType<typeof authLoginOptionsResSchema>>

/**
 * 忘记密码请求传输对象
 */
export const forgotPasswordReqSchema = lazySchema(() => defineSchema(z.object({
  email: emailText('邮箱格式不正确').describe('注册邮箱'),
}), { id: 'ForgotPasswordReqDto' }))

export type ForgotPasswordReqDto = z.infer<ReturnType<typeof forgotPasswordReqSchema>>

/**
 * 忘记密码响应传输对象
 *
 * 无论邮箱是否存在都返回同一提示，避免被用来枚举账号。
 */
export const forgotPasswordResSchema = lazySchema(() => defineSchema(z.object({
  message: z.string().describe('提示信息'),
}), { id: 'ForgotPasswordResDto' }))

export type ForgotPasswordResDto = z.infer<ReturnType<typeof forgotPasswordResSchema>>

/**
 * 重置密码请求传输对象
 */
export const resetPasswordReqSchema = lazySchema(() => defineSchema(z.object({
  token: requiredText('重置令牌不能为空').describe('重置令牌'),
  newPassword: passwordText('新密码不能为空').describe('新密码'),
  confirmPassword: requiredText('确认密码不能为空').describe('确认密码'),
}).refine(value => value.newPassword === value.confirmPassword, {
  error: '两次输入的密码不一致',
  path: ['confirmPassword'],
}), { id: 'ResetPasswordReqDto' }))

export type ResetPasswordReqDto = z.infer<ReturnType<typeof resetPasswordReqSchema>>

/**
 * 重置密码响应传输对象
 */
export const resetPasswordResSchema = lazySchema(() => defineSchema(z.object({
  message: z.string().describe('提示信息'),
}), { id: 'ResetPasswordResDto' }))

export type ResetPasswordResDto = z.infer<ReturnType<typeof resetPasswordResSchema>>
