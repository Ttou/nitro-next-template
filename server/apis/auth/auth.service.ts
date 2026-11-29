import type { Redis } from 'ioredis'
import type { IConfig } from '~server/configs'
import type { AuthLoginOptionsResDto, AuthPublicKeyResDto, LoginReqDto } from '~shared/dtos'
import { Buffer } from 'node:buffer'
import { constants, createPublicKey, privateDecrypt } from 'node:crypto'
import { InjectRedis } from '@nestjs-modules/ioredis'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { StpLogic } from '@xlt-token/core'
import { SysUserEntity } from '~db/entities'
import { CaptchaService } from '~nestjs-modules/captcha'
import { HashService } from '~nestjs-modules/hash'
import { sharedConfig } from '~server/configs'
import { ContextService } from '~server/context'
import { ErrorEnum } from '~server/enums'
import { YesOrNoEnum } from '~shared/enums'

/** 同账号连续失败次数上限，达到后锁定 */
const MAX_LOGIN_FAILURES = 5

/** 账号锁定时长（秒） */
const LOGIN_LOCK_SECONDS = 10 * 60

/** 同 IP 在窗口期内的失败次数上限 */
const MAX_IP_FAILURES = 20

/** IP 失败计数窗口（秒） */
const IP_WINDOW_SECONDS = 10 * 60

@Injectable()
export class AuthService {
  constructor(
    private captchaService: CaptchaService,
    private configService: ConfigService,
    private hashService: HashService,
    private contextService: ContextService,
    private em: EntityManager,
    private stp: StpLogic,
    @InjectRedis() private redis: Redis,
  ) {}

  async login(dto: LoginReqDto) {
    const { captchaId, captchaValue, userName } = dto
    const ip = this.getClientIp()

    await this.assertNotLocked(userName)
    await this.assertIpNotBlocked(ip)

    if (await this.contextService.isCaptchaEnabled()) {
      await this.verifyCaptcha(captchaId, captchaValue)
    }

    const oldRecord = await this.em.findOne(SysUserEntity, {
      userName: { $eq: userName },
      isAvailable: { $eq: YesOrNoEnum.YES },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (!oldRecord) {
      await this.recordFailure(userName, ip)
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    const isMatch = await this.hashService.bcryptVerify({
      password: this.decryptPassword(dto.password),
      hash: oldRecord.password,
    })

    if (!isMatch) {
      await this.recordFailure(userName, ip)
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ACCOUNT_OR_PASSWORD_ERROR))
    }

    await this.redis.del(this.failureKey(userName))

    const token = await this.stp.login(oldRecord.id)

    return token
  }

  /**
   * 刷新登录令牌
   *
   * 旧令牌会被拉黑，前端拿到新令牌后需立即替换
   */
  async refresh() {
    const ctx = this.contextService.createHttpContext()
    const token = await this.stp.getTokenValue(ctx)

    if (!token) {
      throw new UnauthorizedException(ErrorEnum.label(ErrorEnum.TOKEN_INVALID_ERROR))
    }

    const result = await this.stp.refreshToken(token)

    if (!result.ok) {
      throw new UnauthorizedException(ErrorEnum.label(ErrorEnum.TOKEN_INVALID_ERROR))
    }

    return result.accessToken
  }

  async getLoginOptions(): Promise<AuthLoginOptionsResDto> {
    return {
      captchaEnabled: await this.contextService.isCaptchaEnabled(),
    }
  }

  /**
   * 获取登录密码加密公钥
   */
  getPublicKey(): AuthPublicKeyResDto {
    const { publicKey } = this.configService.getOrThrow<IConfig['auth']>('auth')
    const der = createPublicKey(publicKey).export({ type: 'spki', format: 'der' })

    return {
      algorithm: 'RSA-OAEP-256',
      publicKey: der.toString('base64'),
    }
  }

  async logout() {
    const ctx = this.contextService.createHttpContext()
    const token = await this.stp.getTokenValue(ctx)
    await this.stp.logout(token!)
  }

  private async verifyCaptcha(captchaId?: string, captchaValue?: string) {
    if (!captchaId || !captchaValue) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.CAPTCHA_ERROR))
    }

    const isCaseSensitive = await this.contextService.isCaptchaCaseSensitive()
    const isVerify = await this.captchaService.verify(captchaId, captchaValue, isCaseSensitive)

    if (!isVerify) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.CAPTCHA_ERROR))
    }
  }

  /**
   * 账号锁定校验
   *
   * 以锁键剩余 TTL 判断，避免额外的过期时间解析
   */
  private async assertNotLocked(userName: string) {
    const ttl = await this.redis.ttl(this.lockKey(userName))

    if (ttl > 0) {
      const minutes = Math.ceil(ttl / 60)
      throw new BadRequestException(`${ErrorEnum.label(ErrorEnum.LOGIN_LOCKED_ERROR)}，请 ${minutes} 分钟后重试`)
    }
  }

  private async assertIpNotBlocked(ip: string) {
    const failures = Number(await this.redis.get(this.ipFailureKey(ip)) ?? 0)

    if (failures >= MAX_IP_FAILURES) {
      throw new HttpException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        message: ErrorEnum.label(ErrorEnum.LOGIN_TOO_MANY_ERROR),
      }, HttpStatus.TOO_MANY_REQUESTS)
    }
  }

  private async recordFailure(userName: string, ip: string) {
    const userFailures = await this.redis.incr(this.failureKey(userName))

    if (userFailures === 1) {
      await this.redis.expire(this.failureKey(userName), LOGIN_LOCK_SECONDS)
    }

    if (userFailures >= MAX_LOGIN_FAILURES) {
      await this.redis.set(this.lockKey(userName), '1', 'EX', LOGIN_LOCK_SECONDS)
      await this.redis.del(this.failureKey(userName))
    }

    const ipFailures = await this.redis.incr(this.ipFailureKey(ip))

    if (ipFailures === 1) {
      await this.redis.expire(this.ipFailureKey(ip), IP_WINDOW_SECONDS)
    }
  }

  private getClientIp() {
    return this.contextService.getRequest().ip ?? 'unknown'
  }

  /**
   * 解密登录密码，失败时统一按账号或密码错误处理
   */
  private decryptPassword(password: string) {
    const { privateKey } = this.configService.getOrThrow<IConfig['auth']>('auth')

    try {
      return privateDecrypt(
        {
          key: privateKey,
          padding: constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: 'sha256',
        },
        Buffer.from(password, 'base64'),
      ).toString('utf8')
    }
    catch {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ACCOUNT_OR_PASSWORD_ERROR))
    }
  }

  private get keyPrefix() {
    return [sharedConfig.appName, 'login'].join(':')
  }

  private failureKey(userName: string) {
    return `${this.keyPrefix}:fail:${userName}`
  }

  private lockKey(userName: string) {
    return `${this.keyPrefix}:lock:${userName}`
  }

  private ipFailureKey(ip: string) {
    return `${this.keyPrefix}:ip:${ip}`
  }
}
