import type { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm'
/**
 * 鉴权核心服务：登录风控、令牌签发与刷新、注册与邮箱激活、密码找回与重置。
 */
import type { Redis } from 'ioredis'
import type { Database } from '~db/database'
import type { SysUser } from '~db/schema'
import type { IConfig } from '~server/configs'
import type { AuthLoginOptionsResDto, AuthPublicKeyResDto, ForgotPasswordReqDto, LoginReqDto, RegisterReqDto, ResendVerificationReqDto, ResetPasswordReqDto, VerifyEmailReqDto } from '~shared/dtos'
import { Buffer } from 'node:buffer'
import { constants, createPublicKey, privateDecrypt } from 'node:crypto'
import { TransactionHost } from '@nestjs-cls/transactional'
import { InjectRedis } from '@nestjs-modules/ioredis'
import { BadRequestException, HttpException, HttpStatus, Injectable, InternalServerErrorException, Logger, UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectDrizzle } from '@nestjs/drizzle'
import { StpLogic } from '@xlt-token/core'
import { and, eq, or } from 'drizzle-orm'
import { relUserRole, sysRole, sysUser } from '~db/schema'
import { CaptchaService } from '~nestjs-modules/captcha'
import { HashService } from '~nestjs-modules/hash'
import { sharedConfig } from '~server/configs'
import { ErrorEnum } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { MailService } from '~server/modules/mail'
import { PasswordPolicyService } from '~server/modules/password'
import { passwordText } from '~shared/dtos/zod'
import { YesOrNoEnum } from '~shared/enums'
import { generateId } from '~shared/utils'

/** 同账号连续失败次数上限，达到后锁定 */
const MAX_LOGIN_FAILURES = 5

/** 账号锁定时长（秒） */
const LOGIN_LOCK_SECONDS = 10 * 60

/** 同 IP 在窗口期内的失败次数上限 */
const MAX_IP_FAILURES = 20

/** IP 失败计数窗口（秒） */
const IP_WINDOW_SECONDS = 10 * 60

/** 密码重置临时令牌有效期 */
const RESET_PASSWORD_TTL = '15m'

/** 重置链接有效期（分钟），与令牌保持一致 */
const RESET_PASSWORD_EXPIRES_MINUTES = 15

/** 同一邮箱两次找回密码的最小间隔（秒） */
const FORGOT_COOLDOWN_SECONDS = 5 * 60

/** 同一邮箱每日找回密码次数上限 */
const FORGOT_DAILY_MAX = 10

/** 找回密码每日计数窗口（秒） */
const FORGOT_DAILY_WINDOW_SECONDS = 24 * 60 * 60

/** 邮箱激活临时令牌有效期 */
const EMAIL_VERIFY_TTL = '24h'

/** 激活链接有效期（小时） */
const EMAIL_VERIFY_EXPIRES_HOURS = 24

/** 自助注册用户的默认角色标识 */
const DEFAULT_USER_ROLE_KEY = 'sys.role.user'

/** 承载账号登录风控与令牌生命周期管理 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name)

  constructor(
    private captchaService: CaptchaService,
    private configService: ConfigService,
    private hashService: HashService,
    private contextService: ContextService,
    @InjectDrizzle() private db: Database,
    private stp: StpLogic,
    private mailService: MailService,
    private passwordPolicyService: PasswordPolicyService,
    @InjectRedis() private redis: Redis,
    private transactionHost: TransactionHost<TransactionalAdapterDrizzleOrm<Database>>,
  ) {}

  /**
   * 账号登录
   *
   * 先校验账号锁定与 IP 频率，按配置校验图形验证码；密码校验失败会计入失败次数，
   * 达到阈值后锁定账号或封禁 IP，登录成功后签发令牌并清除失败计数。
   */
  async login(dto: LoginReqDto) {
    const { captchaId, captchaValue, userName } = dto
    const ip = this.getClientIp()

    await this.assertNotLocked(userName)
    await this.assertIpNotBlocked(ip)

    if (await this.contextService.isCaptchaEnabled()) {
      await this.verifyCaptcha(captchaId, captchaValue)
    }

    const [oldRecord] = await this.db
      .select()
      .from(sysUser)
      .where(and(
        eq(sysUser.userName, userName),
        eq(sysUser.isAvailable, YesOrNoEnum.YES),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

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

    if (oldRecord.isEmailVerified !== YesOrNoEnum.YES) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.EMAIL_NOT_VERIFIED_ERROR))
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

  /** 返回是否启用图形验证码，供前端决定是否渲染验证码输入框 */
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

  /** 注销当前请求携带的令牌，令牌失效后无法再用于访问 */
  async logout() {
    const ctx = this.contextService.createHttpContext()
    const token = await this.stp.getTokenValue(ctx)
    await this.stp.logout(token!)
  }

  /** 返回自助注册开关，前端据此决定是否展示注册入口 */
  async getRegisterOptions() {
    return {
      enabled: await this.contextService.isRegisterEnabled(),
    }
  }

  /**
   * 自助注册
   *
   * 注册成功后账号处于未激活状态，必须通过邮件中的一次性令牌激活后才能登录。
   */
  async register(dto: RegisterReqDto) {
    if (!(await this.contextService.isRegisterEnabled())) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.REGISTER_DISABLED_ERROR))
    }

    const password = this.decryptPassword(dto.password, '密码格式不正确')
    const passwordCheck = passwordText().safeParse(password)

    if (!passwordCheck.success) {
      throw new BadRequestException(passwordCheck.error.issues[0]?.message ?? '密码格式不正确')
    }

    const [oldRecord] = await this.db
      .select({ id: sysUser.id })
      .from(sysUser)
      .where(or(
        eq(sysUser.userName, dto.userName),
        eq(sysUser.email, dto.email),
      ))
      .limit(1)

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ACCOUNT_OR_EMAIL_EXIST_ERROR))
    }

    const [role] = await this.db
      .select({ id: sysRole.id })
      .from(sysRole)
      .where(and(
        eq(sysRole.roleKey, DEFAULT_USER_ROLE_KEY),
        eq(sysRole.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!role) {
      throw new InternalServerErrorException(`缺少默认角色 ${DEFAULT_USER_ROLE_KEY}，请执行 pnpm db:seed`)
    }

    const user = {
      id: generateId(),
      userName: dto.userName,
      nickName: dto.nickName,
      email: dto.email,
      password: await this.hashService.bcryptCrypto(password),
      passwordUpdatedAt: new Date(),
      isAvailable: YesOrNoEnum.YES,
      isEmailVerified: YesOrNoEnum.NO,
      isDelete: YesOrNoEnum.NO,
    }

    await this.db.transaction(async (tx) => {
      await tx.insert(sysUser).values(user)
      await tx.insert(relUserRole).values({ userId: user.id, roleId: role.id })
    })

    await this.sendVerifyEmail(user)

    return {
      message: '注册成功，请查收激活邮件，激活后即可登录',
    }
  }

  /**
   * 重发激活邮件
   *
   * 无论邮箱是否存在、是否已激活都返回同一提示。
   */
  async resendVerification(dto: ResendVerificationReqDto) {
    const [user] = await this.db
      .select()
      .from(sysUser)
      .where(and(
        eq(sysUser.email, dto.email),
        eq(sysUser.isEmailVerified, YesOrNoEnum.NO),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (user && await this.allowMailSend('verify', dto.email)) {
      await this.sendVerifyEmail(user)
    }

    return {
      message: '如果该邮箱待激活，激活邮件将在几分钟内送达',
    }
  }

  /**
   * 邮箱激活
   *
   * 临时令牌一次性消费；重复点击旧链接会提示失效。
   */
  async verifyEmail(dto: VerifyEmailReqDto) {
    const loginId = await this.stp.consumeTempToken(dto.token)

    if (!loginId) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.EMAIL_VERIFY_TOKEN_INVALID_ERROR))
    }

    const [user] = await this.db
      .select()
      .from(sysUser)
      .where(and(
        eq(sysUser.id, loginId),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!user) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    if (user.isEmailVerified !== YesOrNoEnum.YES) {
      await this.db
        .update(sysUser)
        .set({ isEmailVerified: YesOrNoEnum.YES })
        .where(eq(sysUser.id, user.id))
    }

    return {
      message: '账号激活成功，请登录',
    }
  }

  /** 发送激活邮件；发送失败只记录日志，用户可通过重发接口再次获取 */
  private async sendVerifyEmail(user: Pick<SysUser, 'id' | 'email' | 'nickName' | 'userName'>) {
    try {
      const token = await this.stp.createTempToken(user.id, EMAIL_VERIFY_TTL)
      const verifyUrl = `${this.mailService.getPublicUrl()}/activate?token=${encodeURIComponent(token)}`

      await this.mailService.enqueue({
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
      this.logger.error(error)
    }
  }

  /**
   * 忘记密码
   *
   * 无论邮箱是否存在都返回同一提示；命中用户时生成一次性临时令牌并异步投递邮件。
   */
  async forgotPassword(dto: ForgotPasswordReqDto) {
    const [user] = await this.db
      .select()
      .from(sysUser)
      .where(and(
        eq(sysUser.email, dto.email),
        eq(sysUser.isAvailable, YesOrNoEnum.YES),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (user && await this.allowMailSend('forgot', dto.email)) {
      try {
        const token = await this.stp.createTempToken(user.id, RESET_PASSWORD_TTL)
        const resetUrl = `${this.mailService.getPublicUrl()}/reset-password?token=${encodeURIComponent(token)}`

        await this.mailService.enqueue({
          mailType: 'resetPassword',
          to: dto.email,
          bizType: 'user',
          bizId: user.id,
          data: {
            userName: user.nickName || user.userName,
            resetUrl,
            expiresMinutes: RESET_PASSWORD_EXPIRES_MINUTES,
          },
        })
      }
      catch (error) {
        // 邮件投递失败不回传，避免通过接口探测邮箱是否存在
        this.logger.error(error)
      }
    }

    return {
      message: '如果该邮箱已注册，重置邮件将在几分钟内送达',
    }
  }

  /**
   * 重置密码
   *
   * 临时令牌由存储层原子消费，重复提交会直接失效；成功后踢掉全部在线会话。
   */
  async resetPassword(dto: ResetPasswordReqDto) {
    const loginId = await this.stp.consumeTempToken(dto.token)

    if (!loginId) {
      throw new BadRequestException('重置链接已失效或已使用，请重新发起')
    }

    const [user] = await this.db
      .select()
      .from(sysUser)
      .where(and(
        eq(sysUser.id, loginId),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!user) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    await this.passwordPolicyService.assertNotReused(user, dto.newPassword)

    const oldPasswordHash = user.password
    const password = await this.hashService.bcryptCrypto(dto.newPassword)

    // 历史密码裁剪、新历史写入与密码更新必须原子完成，任一步失败整体回滚
    await this.transactionHost.withTransaction(async () => {
      const tx = this.transactionHost.tx

      await tx
        .update(sysUser)
        .set({
          password,
          passwordUpdatedAt: new Date(),
        })
        .where(eq(sysUser.id, loginId))

      await this.passwordPolicyService.recordPasswordChange(tx, loginId, oldPasswordHash)
    })

    // 密码已变更，登出该账号全部设备的在线会话
    await this.stp.logoutByLoginId(loginId)

    return {
      message: '密码重置成功，请重新登录',
    }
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
  private decryptPassword(password: string, message = ErrorEnum.label(ErrorEnum.ACCOUNT_OR_PASSWORD_ERROR)) {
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
      throw new BadRequestException(message)
    }
  }

  /**
   * 邮件发送频率限制
   *
   * 同一邮箱 5 分钟内只发一封、每天最多 10 封；超限时静默跳过，接口仍返回统一提示。
   */
  private async allowMailSend(kind: 'forgot' | 'verify', email: string) {
    const cooldownKey = `${this.keyPrefix}:${kind}:cooldown:${email}`
    const dailyKey = `${this.keyPrefix}:${kind}:daily:${email}`
    const allowed = await this.redis.set(cooldownKey, '1', 'EX', FORGOT_COOLDOWN_SECONDS, 'NX')

    if (!allowed) {
      return false
    }

    const count = await this.redis.incr(dailyKey)

    if (count === 1) {
      await this.redis.expire(dailyKey, FORGOT_DAILY_WINDOW_SECONDS)
    }

    return count <= FORGOT_DAILY_MAX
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
