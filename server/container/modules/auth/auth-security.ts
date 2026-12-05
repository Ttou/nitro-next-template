import type { AppConfigService } from '~server/container/infra/config'
import type { RedisClient } from '~server/container/infra/redis'
import { Buffer } from 'node:buffer'
import { constants, privateDecrypt } from 'node:crypto'
import { HTTPError } from 'nitro/h3'
import { ErrorEnum } from '~server/constants/enums'
import { Component } from '~server/container/component'
import { SysConfigService } from '~server/container/modules/system/sys-config'
import { resolve } from '~server/container/registry'
import { readSecretFile } from '~server/lib/secrets'
import { YesOrNoEnum } from '~shared/enums'

/** 同账号连续失败次数上限，达到后锁定 */
const MAX_LOGIN_FAILURES = 5

/** 账号锁定时长（秒） */
const LOGIN_LOCK_SECONDS = 10 * 60

/** 同 IP 在窗口期内的失败次数上限 */
const MAX_IP_FAILURES = 20

/** IP 失败计数窗口（秒） */
const IP_WINDOW_SECONDS = 10 * 60

/** 同一邮箱两次找回密码的最小间隔（秒） */
const FORGOT_COOLDOWN_SECONDS = 5 * 60

/** 同一邮箱每日找回密码次数上限 */
const FORGOT_DAILY_MAX = 10

/** 找回密码每日计数窗口（秒） */
const FORGOT_DAILY_WINDOW_SECONDS = 24 * 60 * 60

/** 验证码缓存有效期（秒），领取接口与尝试计数共用 */
export const CAPTCHA_TTL_SECONDS = 3 * 60

/** 同 IP 每分钟可领取的验证码图片上限 */
const MAX_CAPTCHA_REQUESTS = 30

/** 验证码图片领取计数窗口（秒） */
const CAPTCHA_WINDOW_SECONDS = 60

/**
 * 单张验证码可尝试的次数上限
 *
 * 验证码 3 分钟内可被反复提交，不限制次数等于允许在有效期内穷举，
 * 因此达到上限即作废，强制换一张重新猜。
 */
const MAX_CAPTCHA_ATTEMPTS = 3

/**
 * 登录安全：验证码、失败锁定、IP 封禁与邮件发送频率限制
 *
 * `SysConfigService`（order 290）比本组件（order 130）晚初始化，因此只能运行期 `resolve`，
 * 不能放进 `asyncInit` / `probe`。详见 `component.ts` 的 order 契约说明。
 */
export class AuthSecurityService extends Component<{ config: AppConfigService, redis: RedisClient }> {
  static override readonly key = 'authSecurity'
  static override readonly order = 130

  /** 配置缺失时保持启用，避免误关闭登录安全校验 */
  async isCaptchaEnabled(): Promise<boolean> {
    const value = await resolve(SysConfigService).getValue('sys.captcha.enabled')
    return value === undefined
      ? true
      : value === YesOrNoEnum.YES
  }

  /** 配置缺失时默认关闭，避免未配置环境被批量注册 */
  async isRegisterEnabled(): Promise<boolean> {
    const value = await resolve(SysConfigService).getValue('sys.register.enabled')
    return value === YesOrNoEnum.YES
  }

  /**
   * 校验图形验证码，与 CaptchaService 一致：默认忽略大小写，校验通过后删除缓存。
   * 验证码键前缀必须与 `${appName}:captcha` 配置一致。
   *
   * 失败同样要计数：同一张验证码超过 {@link MAX_CAPTCHA_ATTEMPTS} 次即作废，
   * 传入 `ip` 时还会累加 IP 失败次数，使其能被 {@link assertIpNotBlocked} 拦住。
   */
  async verifyCaptcha(captchaId?: string, captchaValue?: string, ip?: string): Promise<void> {
    if (!captchaId || !captchaValue) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.CAPTCHA_ERROR),
      })
    }

    const caseSensitive = (await resolve(SysConfigService).getValue('sys.captcha.caseSensitive')) === YesOrNoEnum.YES
    const cacheKey = `${this.deps.config.value.appName}:captcha:${captchaId}`
    const stored = await this.deps.redis.client.get(cacheKey)

    const isMatch = stored !== null && (caseSensitive
      ? stored === captchaValue
      : stored.toLowerCase() === captchaValue.toLowerCase())

    if (!isMatch) {
      await this.#recordCaptchaFailure(captchaId, cacheKey, ip)

      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.CAPTCHA_ERROR),
      })
    }

    await this.deps.redis.client.del(cacheKey)
  }

  /** 领取验证码图片的频率限制：同 IP 每分钟不超过 {@link MAX_CAPTCHA_REQUESTS} 次 */
  async assertCaptchaRequestAllowed(ip: string): Promise<void> {
    const redis = this.deps.redis.client
    const key = `${this.#keyPrefix()}:captcha:req:${ip}`
    const requests = await redis.incr(key)

    if (requests === 1) {
      await redis.expire(key, CAPTCHA_WINDOW_SECONDS)
    }

    if (requests > MAX_CAPTCHA_REQUESTS) {
      throw new HTTPError({
        status: 429,
        message: ErrorEnum.label(ErrorEnum.REQUEST_TOO_MANY_ERROR),
      })
    }
  }

  /** 解密 RSA-OAEP(SHA-256) 密文，格式错误时按调用方给的提示处理 */
  decryptPassword(password: string, message = ErrorEnum.label(ErrorEnum.ACCOUNT_OR_PASSWORD_ERROR)): string {
    try {
      return privateDecrypt(
        {
          key: readSecretFile('auth-rsa-private.pem'),
          padding: constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: 'sha256',
        },
        Buffer.from(password, 'base64'),
      ).toString('utf8')
    }
    catch {
      throw new HTTPError({
        status: 400,
        message,
      })
    }
  }

  /** 以锁键剩余 TTL 判断账号是否仍在锁定期 */
  async assertNotLocked(userName: string): Promise<void> {
    const ttl = await this.deps.redis.client.ttl(this.#lockKey(userName))

    if (ttl > 0) {
      const minutes = Math.ceil(ttl / 60)
      throw new HTTPError({
        status: 400,
        message: `${ErrorEnum.label(ErrorEnum.LOGIN_LOCKED_ERROR)}，请 ${minutes} 分钟后重试`,
      })
    }
  }

  async assertIpNotBlocked(ip: string): Promise<void> {
    const failures = Number(await this.deps.redis.client.get(this.#ipFailureKey(ip)) ?? 0)

    if (failures >= MAX_IP_FAILURES) {
      throw new HTTPError({
        status: 429,
        message: ErrorEnum.label(ErrorEnum.LOGIN_TOO_MANY_ERROR),
      })
    }
  }

  /** 记录一次失败尝试；账号达到阈值时锁定并清空计数 */
  async recordFailure(userName: string, ip: string): Promise<void> {
    const redis = this.deps.redis.client
    const userFailures = await redis.incr(this.#failureKey(userName))

    if (userFailures === 1) {
      await redis.expire(this.#failureKey(userName), LOGIN_LOCK_SECONDS)
    }

    if (userFailures >= MAX_LOGIN_FAILURES) {
      await redis.set(this.#lockKey(userName), '1', 'EX', LOGIN_LOCK_SECONDS)
      await redis.del(this.#failureKey(userName))
    }

    await this.recordIpFailure(ip)
  }

  /** 只累加 IP 失败次数：验证码错误等无法定位到账号的失败走这里 */
  async recordIpFailure(ip: string): Promise<void> {
    const redis = this.deps.redis.client
    const ipFailures = await redis.incr(this.#ipFailureKey(ip))

    if (ipFailures === 1) {
      await redis.expire(this.#ipFailureKey(ip), IP_WINDOW_SECONDS)
    }
  }

  async clearFailure(userName: string): Promise<void> {
    await this.deps.redis.client.del(this.#failureKey(userName))
  }

  /** 邮件发送频率限制：同一邮箱 5 分钟一封、每天最多 10 封，超限静默跳过 */
  async allowMailSend(kind: 'forgot' | 'verify', email: string): Promise<boolean> {
    const redis = this.deps.redis.client
    const cooldownKey = `${this.#keyPrefix()}:${kind}:cooldown:${email}`
    const dailyKey = `${this.#keyPrefix()}:${kind}:daily:${email}`
    const allowed = await redis.set(cooldownKey, '1', 'EX', FORGOT_COOLDOWN_SECONDS, 'NX')

    if (!allowed) {
      return false
    }

    const count = await redis.incr(dailyKey)

    if (count === 1) {
      await redis.expire(dailyKey, FORGOT_DAILY_WINDOW_SECONDS)
    }

    return count <= FORGOT_DAILY_MAX
  }

  #keyPrefix(): string {
    return [this.deps.config.value.appName, 'login'].join(':')
  }

  /** 记录一次验证码失败：达到尝试上限即作废该验证码，并按需累加 IP 失败次数 */
  async #recordCaptchaFailure(captchaId: string, cacheKey: string, ip?: string): Promise<void> {
    const redis = this.deps.redis.client
    const attemptKey = `${this.deps.config.value.appName}:captcha:attempt:${captchaId}`
    const attempts = await redis.incr(attemptKey)

    if (attempts === 1) {
      await redis.expire(attemptKey, CAPTCHA_TTL_SECONDS)
    }

    if (attempts >= MAX_CAPTCHA_ATTEMPTS) {
      await redis.del(cacheKey, attemptKey)
    }

    if (ip) {
      await this.recordIpFailure(ip)
    }
  }

  #failureKey(userName: string): string {
    return `${this.#keyPrefix()}:fail:${userName}`
  }

  #lockKey(userName: string): string {
    return `${this.#keyPrefix()}:lock:${userName}`
  }

  #ipFailureKey(ip: string): string {
    return `${this.#keyPrefix()}:ip:${ip}`
  }
}
