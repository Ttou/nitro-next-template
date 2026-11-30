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
