import type { AppConfigService } from '~server/container/infra/config'
import type { RedisClient } from '~server/container/infra/redis'
import { Buffer } from 'node:buffer'
import { constants, privateDecrypt } from 'node:crypto'
import { HTTPError } from 'nitro/h3'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Component } from '~server/container/component'
import { SysConfigService } from '~server/container/modules/system/sys-config'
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

/** 登录安全：验证码、失败锁定、IP 封禁与邮件发送频率限制 */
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
   */
  async verifyCaptcha(captchaId?: string, captchaValue?: string): Promise<void> {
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
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.CAPTCHA_ERROR),
      })
    }

    await this.deps.redis.client.del(cacheKey)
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
