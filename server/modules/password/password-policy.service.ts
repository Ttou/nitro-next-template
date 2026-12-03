import type { Database } from '~db/database'
import type { SysUser } from '~db/schema'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, desc, eq, inArray } from 'drizzle-orm'
import { sysConfig, sysPasswordHistory } from '~db/schema'
import { HashService } from '~nestjs-modules/hash'
import { ErrorEnum } from '~server/enums'
import { YesOrNoEnum } from '~shared/enums'

/** 密码策略 */
export interface PasswordPolicy {
  /** 禁止复用最近 N 次密码，0 表示不保留历史 */
  historyCount: number
  /** 密码有效期（天），0 表示永不过期 */
  expireDays: number
}

/** 未配置历史次数时的默认保留条数 */
const DEFAULT_HISTORY_COUNT = 5
/** 未配置有效期时的默认值，0 表示永不过期 */
const DEFAULT_EXPIRE_DAYS = 0
/** 一天的毫秒数，用于有效期换算 */
const DAY_MS = 24 * 60 * 60 * 1000

/** 解析非负整数配置，非法值回退默认 */
function toNonNegativeInt(value: string | undefined, fallback: number) {
  const parsed = Number(value)

  return Number.isInteger(parsed) && parsed >= 0
    ? parsed
    : fallback
}

/**
 * 密码策略服务：统一读取历史复用次数与有效期配置，并提供过期判断、复用校验与变更记录
 */
@Injectable()
export class PasswordPolicyService {
  constructor(
    @InjectDrizzle() private db: Database,
    private hashService: HashService,
  ) {}

  /** 读取密码历史与有效期配置 */
  async getPolicy(): Promise<PasswordPolicy> {
    const configs = await this.db
      .select({
        configKey: sysConfig.configKey,
        configValue: sysConfig.configValue,
      })
      .from(sysConfig)
      .where(and(
        inArray(sysConfig.configKey, ['sys.password.historyCount', 'sys.password.expireDays']),
        eq(sysConfig.isDelete, YesOrNoEnum.NO),
      ))
    const configMap = new Map(configs.map(config => [config.configKey, config.configValue]))

    return {
      historyCount: toNonNegativeInt(configMap.get('sys.password.historyCount'), DEFAULT_HISTORY_COUNT),
      expireDays: toNonNegativeInt(configMap.get('sys.password.expireDays'), DEFAULT_EXPIRE_DAYS),
    }
  }

  /** 密码是否已超过有效期 */
  async isPasswordExpired(user: Pick<SysUser, 'createdAt' | 'passwordUpdatedAt'>) {
    const { expireDays } = await this.getPolicy()

    if (expireDays <= 0) {
      return false
    }

    // 历史数据没有密码更新时间时，以创建时间作为起点
    const updatedAt = user.passwordUpdatedAt ?? user.createdAt

    return Date.now() - new Date(updatedAt).getTime() > expireDays * DAY_MS
  }

  /** 新密码不能与当前密码或最近 N 次历史密码相同 */
  async assertNotReused(user: Pick<SysUser, 'id' | 'password'>, newPassword: string) {
    const { historyCount } = await this.getPolicy()
    const hashes = [user.password]

    if (historyCount > 0) {
      const histories = await this.db
        .select({ passwordHash: sysPasswordHistory.passwordHash })
        .from(sysPasswordHistory)
        .where(eq(sysPasswordHistory.userId, user.id))
        .orderBy(desc(sysPasswordHistory.createdAt), desc(sysPasswordHistory.id))
        .limit(historyCount)

      hashes.push(...histories.map(history => history.passwordHash))
    }

    for (const hash of hashes) {
      const isReused = await this.hashService.bcryptVerify({
        password: newPassword,
        hash,
      })

      if (isReused) {
        throw new BadRequestException(ErrorEnum.label(ErrorEnum.PASSWORD_REUSED_ERROR))
      }
    }
  }

  /**
   * 记录旧密码并裁剪历史
   *
   * 使用调用方传入的数据库句柄：密码历史裁剪、新历史写入与用户密码更新必须在同一事务内，
   * 失败时一起回滚，避免历史已被清理但密码未生效。
   */
  async recordPasswordChange(db: Database, userId: string, oldPasswordHash: string) {
    const { historyCount } = await this.getPolicy()

    if (historyCount <= 0) {
      await db
        .delete(sysPasswordHistory)
        .where(eq(sysPasswordHistory.userId, userId))
      return
    }

    const histories = await db
      .select({ id: sysPasswordHistory.id })
      .from(sysPasswordHistory)
      .where(eq(sysPasswordHistory.userId, userId))
      .orderBy(desc(sysPasswordHistory.createdAt), desc(sysPasswordHistory.id))
    // 旧密码即将插入为最新一条，只保留最近 historyCount - 1 条旧记录
    const overflow = histories.slice(historyCount - 1)

    if (overflow.length > 0) {
      await db
        .delete(sysPasswordHistory)
        .where(inArray(sysPasswordHistory.id, overflow.map(history => history.id)))
    }

    await db
      .insert(sysPasswordHistory)
      .values({
        userId,
        passwordHash: oldPasswordHash,
      })
  }
}
