import type { H3Event } from 'nitro/h3'
import type { SysUser } from '~db/schema'
import { Buffer } from 'node:buffer'
import { constants, privateDecrypt } from 'node:crypto'
import { isIP } from 'node:net'
import { getRequestIP, HTTPError } from 'nitro/h3'
import { ErrorEnum } from '~server/constants/enums'
import { getConfig } from '~server/infra/config'
import { logger } from '~server/infra/logger'
import { redisClient } from '~server/infra/redis'
import { readSecretFile } from '~server/infra/secrets'
import { getXltInstance } from '~server/infra/xlt'
import { getPublicUrl } from '~server/modules/mail/mail'
import { enqueueMail } from '~server/modules/mail/mail-service'
import { getSysConfigValue } from '~server/modules/system/sys-config'
import { YesOrNoEnum } from '~shared/enums'

/** 同账号连续失败次数上限，达到后锁定 */
const MAX_LOGIN_FAILURES = 5

/** 账号锁定时长（秒） */
const LOGIN_LOCK_SECONDS = 10 * 60

/** 同 IP 在窗口期内的失败次数上限 */
const MAX_IP_FAILURES = 20

/** IP 失败计数窗口（秒） */
const IP_WINDOW_SECONDS = 10 * 60

/** 邮箱激活临时令牌有效期 */
const EMAIL_VERIFY_TTL = '24h'

/** 激活链接有效期（小时） */
const EMAIL_VERIFY_EXPIRES_HOURS = 24

/** 同一邮箱两次找回密码的最小间隔（秒） */
const FORGOT_COOLDOWN_SECONDS = 5 * 60

/** 同一邮箱每日找回密码次数上限 */
const FORGOT_DAILY_MAX = 10

/** 找回密码每日计数窗口（秒） */
const FORGOT_DAILY_WINDOW_SECONDS = 24 * 60 * 60

/** 配置缺失时保持启用，避免误关闭登录安全校验 */
export async function isCaptchaEnabled() {
  const value = await getSysConfigValue('sys.captcha.enabled')
  return value === undefined
    ? true
    : value === YesOrNoEnum.YES
}

/** 配置缺失时默认关闭，避免未配置环境被批量注册 */
export async function isRegisterEnabled() {
  const value = await getSysConfigValue('sys.register.enabled')
  return value === YesOrNoEnum.YES
}

/**
 * 校验图形验证码，与 CaptchaService 一致：默认忽略大小写，校验通过后删除缓存。
 * 验证码键前缀必须与 `${appName}:captcha` 配置一致。
 */
export async function verifyCaptcha(captchaId?: string, captchaValue?: string) {
  if (!captchaId || !captchaValue) {
    throw new HTTPError({
      status: 400,
      message: ErrorEnum.label(ErrorEnum.CAPTCHA_ERROR),
    })
  }

  const caseSensitive = (await getSysConfigValue('sys.captcha.caseSensitive')) === YesOrNoEnum.YES
  const cacheKey = `${getConfig().appName}:captcha:${captchaId}`
  const stored = await redisClient.get(cacheKey)

  const isMatch = stored !== null && (caseSensitive
    ? stored === captchaValue
    : stored.toLowerCase() === captchaValue.toLowerCase())

  if (!isMatch) {
    throw new HTTPError({
      status: 400,
      message: ErrorEnum.label(ErrorEnum.CAPTCHA_ERROR),
    })
  }

  await redisClient.del(cacheKey)
}

/** 解密 RSA-OAEP(SHA-256) 密文，格式错误时按调用方给的提示处理 */
export function decryptPassword(password: string, message = ErrorEnum.label(ErrorEnum.ACCOUNT_OR_PASSWORD_ERROR)) {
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

/**
 * 从代理头取真实客户端地址
 *
 * 服务部署在 nginx 之后，socket 对端是代理容器而不是用户：
 * - `X-Real-IP` 由 nginx 用 `$remote_addr` 覆盖写入，不可被客户端伪造，优先采信；
 * - `X-Forwarded-For` 由代理在末尾追加，最左跳来自客户端、可伪造，因此取最右一跳。
 * 取值必须能解析成合法 IP，否则回落到 socket 地址。
 */
function readForwardedIp(event: H3Event): string | undefined {
  const realIp = event.req.headers.get('x-real-ip')?.trim()

  if (realIp && isIP(realIp)) {
    return realIp
  }

  const forwarded = event.req.headers.get('x-forwarded-for')

  if (!forwarded) {
    return undefined
  }

  const lastHop = forwarded
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
    .at(-1)

  return lastHop && isIP(lastHop)
    ? lastHop
    : undefined
}

/** 取客户端 IP：优先代理头，直连时回落到 socket 远端地址 */
export function getClientIp(event: H3Event) {
  return readForwardedIp(event) ?? getRequestIP(event) ?? 'unknown'
}

function keyPrefix() {
  return [getConfig().appName, 'login'].join(':')
}

function failureKey(userName: string) {
  return `${keyPrefix()}:fail:${userName}`
}

function lockKey(userName: string) {
  return `${keyPrefix()}:lock:${userName}`
}

function ipFailureKey(ip: string) {
  return `${keyPrefix()}:ip:${ip}`
}

/** 以锁键剩余 TTL 判断账号是否仍在锁定期 */
export async function assertNotLocked(userName: string) {
  const ttl = await redisClient.ttl(lockKey(userName))

  if (ttl > 0) {
    const minutes = Math.ceil(ttl / 60)
    throw new HTTPError({
      status: 400,
      message: `${ErrorEnum.label(ErrorEnum.LOGIN_LOCKED_ERROR)}，请 ${minutes} 分钟后重试`,
    })
  }
}

export async function assertIpNotBlocked(ip: string) {
  const failures = Number(await redisClient.get(ipFailureKey(ip)) ?? 0)

  if (failures >= MAX_IP_FAILURES) {
    throw new HTTPError({
      status: 429,
      message: ErrorEnum.label(ErrorEnum.LOGIN_TOO_MANY_ERROR),
    })
  }
}

/** 记录一次失败尝试；账号达到阈值时锁定并清空计数 */
export async function recordFailure(userName: string, ip: string) {
  const userFailures = await redisClient.incr(failureKey(userName))

  if (userFailures === 1) {
    await redisClient.expire(failureKey(userName), LOGIN_LOCK_SECONDS)
  }

  if (userFailures >= MAX_LOGIN_FAILURES) {
    await redisClient.set(lockKey(userName), '1', 'EX', LOGIN_LOCK_SECONDS)
    await redisClient.del(failureKey(userName))
  }

  const ipFailures = await redisClient.incr(ipFailureKey(ip))

  if (ipFailures === 1) {
    await redisClient.expire(ipFailureKey(ip), IP_WINDOW_SECONDS)
  }
}

export async function clearFailure(userName: string) {
  await redisClient.del(failureKey(userName))
}

/** 邮件发送频率限制：同一邮箱 5 分钟一封、每天最多 10 封，超限静默跳过 */
export async function allowMailSend(kind: 'forgot' | 'verify', email: string) {
  const cooldownKey = `${keyPrefix()}:${kind}:cooldown:${email}`
  const dailyKey = `${keyPrefix()}:${kind}:daily:${email}`
  const allowed = await redisClient.set(cooldownKey, '1', 'EX', FORGOT_COOLDOWN_SECONDS, 'NX')

  if (!allowed) {
    return false
  }

  const count = await redisClient.incr(dailyKey)

  if (count === 1) {
    await redisClient.expire(dailyKey, FORGOT_DAILY_WINDOW_SECONDS)
  }

  return count <= FORGOT_DAILY_MAX
}

/** 发送激活邮件；发送失败只记录日志，用户可通过重发接口再次获取 */
export async function sendVerifyEmail(user: Pick<SysUser, 'id' | 'email' | 'nickName' | 'userName'>) {
  try {
    const token = await getXltInstance().stpLogic.createTempToken(user.id, EMAIL_VERIFY_TTL)
    const verifyUrl = `${getPublicUrl()}/activate?token=${encodeURIComponent(token)}`

    await enqueueMail({
      mailType: 'verifyEmail',
      to: user.email!,
      bizType: 'user',
      bizId: user.id,
      data: {
        userName: user.nickName || user.userName,
        verifyUrl,
        expiresHours: EMAIL_VERIFY_EXPIRES_HOURS,
      },
    })
  }
  catch (error) {
    logger.error(error)
  }
}
