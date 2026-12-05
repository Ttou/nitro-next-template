import { Buffer } from 'node:buffer'
import { constants, privateDecrypt } from 'node:crypto'
import { HTTPError } from 'nitro/h3'
import { ErrorEnum } from '~server/constants/enums'
import { Component } from '~server/container/component'
import { CacheService } from '~server/container/modules/system/cache'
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

/** 同 IP 在窗口期内的注册次数上限 */
const MAX_REGISTER_PER_IP = 5

/** 注册计数窗口（秒） */
const REGISTER_WINDOW_SECONDS = 10 * 60

/** 同一 IP 在窗口期内可触发的找回 / 激活邮件次数上限 */
const MAX_MAIL_REQUESTS_PER_IP = 10

/** 发信请求计数窗口（秒） */
const MAIL_REQUEST_WINDOW_SECONDS = 10 * 60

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

/** 验证码答案与尝试计数的键命名空间，完整键为 `${appName}:captcha:{captchaId}` */
const CAPTCHA_NAMESPACE = 'captcha'

/** 登录失败计数、锁定、IP 封禁与发信冷却的键命名空间，完整键为 `${appName}:login:{key}` */
const LOGIN_NAMESPACE = 'login'

/**
 * 登录安全：验证码、失败锁定、IP 封禁与邮件发送频率限制
 *
 * `SysConfigService`（order 290）与 `CacheService`（order 280）都比本组件（order 130）晚初始化，
 * 因此只能运行期 `resolve`，不能放进 `asyncInit` / `probe`。详见 `component.ts` 的 order 契约说明。
 */
export class AuthSecurityService extends Component {
  static override readonly key = 'authSecurity'
  static override readonly order = 130

  /** 缓存组件：键按命名空间隔离，验证码与登录计数互不干扰，也不会被「清空缓存」误删 */
  #cache(): CacheService {
    return resolve(CacheService)
  }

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
    const stored = await this.#cache().get<string>(captchaId, { namespace: CAPTCHA_NAMESPACE })

    const isMatch = stored !== null && (caseSensitive
      ? stored === captchaValue
      : stored.toLowerCase() === captchaValue.toLowerCase())

    if (!isMatch) {
      await this.#recordCaptchaFailure(captchaId, ip)

      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.CAPTCHA_ERROR),
      })
    }

    await this.#cache().delete([captchaId], { namespace: CAPTCHA_NAMESPACE })
  }

  /** 领取验证码图片的频率限制：同 IP 每分钟不超过 {@link MAX_CAPTCHA_REQUESTS} 次 */
  async assertCaptchaRequestAllowed(ip: string): Promise<void> {
    const requests = await this.#cache().incr(`captcha:req:${ip}`, CAPTCHA_WINDOW_SECONDS, { namespace: LOGIN_NAMESPACE })

    if (requests > MAX_CAPTCHA_REQUESTS) {
      throw new HTTPError({
        status: 429,
        message: ErrorEnum.label(ErrorEnum.REQUEST_TOO_MANY_ERROR),
      })
    }
  }

  /**
   * 注册频率限制：同 IP 在 {@link REGISTER_WINDOW_SECONDS} 秒内不超过 {@link MAX_REGISTER_PER_IP} 次。
   *
   * 邮箱维度的发信冷却挡不住「换邮箱批量注册」，因此再按 IP 独立计数。
   * 计数放在验证码校验之后：猜错验证码不消耗注册额度，避免正常用户重试几次就被误伤。
   */
  async assertRegisterAllowed(ip: string): Promise<void> {
    const count = await this.#cache().incr(`register:${ip}`, REGISTER_WINDOW_SECONDS, { namespace: LOGIN_NAMESPACE })

    if (count > MAX_REGISTER_PER_IP) {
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
    const ttl = await this.#cache().ttl(`lock:${userName}`, { namespace: LOGIN_NAMESPACE })

    if (ttl > 0) {
      const minutes = Math.ceil(ttl / 60)
      throw new HTTPError({
        status: 400,
        message: `${ErrorEnum.label(ErrorEnum.LOGIN_LOCKED_ERROR)}，请 ${minutes} 分钟后重试`,
      })
    }
  }

  /** 读取失败时按 0 处理：Redis 不可用不该让正常登录全部 500，密码校验仍是硬门槛 */
  async assertIpNotBlocked(ip: string): Promise<void> {
    const failures = Number(await this.#cache().get<number>(`ip:${ip}`, { namespace: LOGIN_NAMESPACE }) ?? 0)

    if (failures >= MAX_IP_FAILURES) {
      throw new HTTPError({
        status: 429,
        message: ErrorEnum.label(ErrorEnum.LOGIN_TOO_MANY_ERROR),
      })
    }
  }

  /** 记录一次失败尝试；账号达到阈值时锁定并清空计数 */
  async recordFailure(userName: string, ip: string): Promise<void> {
    const cache = this.#cache()
    const userFailures = await cache.incr(`fail:${userName}`, LOGIN_LOCK_SECONDS, { namespace: LOGIN_NAMESPACE })

    if (userFailures >= MAX_LOGIN_FAILURES) {
      await cache.set(`lock:${userName}`, '1', LOGIN_LOCK_SECONDS, { namespace: LOGIN_NAMESPACE })
      await cache.delete([`fail:${userName}`], { namespace: LOGIN_NAMESPACE })
    }

    await this.recordIpFailure(ip)
  }

  /** 只累加 IP 失败次数：验证码错误等无法定位到账号的失败走这里 */
  async recordIpFailure(ip: string): Promise<void> {
    await this.#cache().incr(`ip:${ip}`, IP_WINDOW_SECONDS, { namespace: LOGIN_NAMESPACE })
  }

  /**
   * 登录成功后清空失败计数。
   *
   * IP 计数必须一并清除：否则同一出口 IP（NAT / 办公网）累计的失败会在窗口内
   * 一直保留，把随后正常登录的用户一起拖进 429。
   */
  async clearFailure(userName: string, ip?: string): Promise<void> {
    const keys = [`fail:${userName}`]

    if (ip) {
      keys.push(`ip:${ip}`)
    }

    await this.#cache().delete(keys, { namespace: LOGIN_NAMESPACE })
  }

  /** 邮件发送频率限制：同一邮箱 5 分钟一封、每天最多 10 封，超限静默跳过 */
  async allowMailSend(kind: 'forgot' | 'verify', email: string): Promise<boolean> {
    const cache = this.#cache()
    const allowed = await cache.setIfAbsent(`${kind}:cooldown:${email}`, '1', FORGOT_COOLDOWN_SECONDS, { namespace: LOGIN_NAMESPACE })

    if (!allowed) {
      return false
    }

    const count = await cache.incr(`${kind}:daily:${email}`, FORGOT_DAILY_WINDOW_SECONDS, { namespace: LOGIN_NAMESPACE })

    return count <= FORGOT_DAILY_MAX
  }

  /**
   * 无登录态发信接口的 IP 限流（找回密码 / 重发激活）。
   *
   * 单邮箱冷却挡不住「换邮箱批量触发」：不加按 IP 的额度，匿名请求就能刷爆 SMTP 额度。
   */
  async assertMailRequestAllowed(ip: string): Promise<void> {
    const count = await this.#cache().incr(`mail:req:${ip}`, MAIL_REQUEST_WINDOW_SECONDS, { namespace: LOGIN_NAMESPACE })

    if (count > MAX_MAIL_REQUESTS_PER_IP) {
      throw new HTTPError({
        status: 429,
        message: ErrorEnum.label(ErrorEnum.REQUEST_TOO_MANY_ERROR),
      })
    }
  }

  /** 记录一次验证码失败：达到尝试上限即作废该验证码，并按需累加 IP 失败次数 */
  async #recordCaptchaFailure(captchaId: string, ip?: string): Promise<void> {
    const cache = this.#cache()
    const attemptKey = `attempt:${captchaId}`
    const attempts = await cache.incr(attemptKey, CAPTCHA_TTL_SECONDS, { namespace: CAPTCHA_NAMESPACE })

    if (attempts >= MAX_CAPTCHA_ATTEMPTS) {
      await cache.delete([captchaId, attemptKey], { namespace: CAPTCHA_NAMESPACE })
    }

    if (ip) {
      await this.recordIpFailure(ip)
    }
  }
}
