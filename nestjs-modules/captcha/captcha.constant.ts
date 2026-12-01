import type { CaptchaModuleOptions } from './captcha.interface'

/**
 * 验证码模块的注入 token 与默认配置。
 */

/** 注入 Redis 客户端的 DI token，由模块把外部传入的 redisToken 别名到这里 */
export const CAPTCHA_REDIS = Symbol('CAPTCHA_REDIS')

/** 默认 30 秒过期，兼顾用户输入耗时与防暴力破解 */
export const defaultOptions: Partial<CaptchaModuleOptions> = {
  keyPrefix: 'captcha',
  expire: '30s',
}
