import type { Database as DrizzleDatabase } from '~db/database'
import type { SysUser } from '~db/schema'
import type { Database } from '~server/core/database'
import { desc, eq, inArray } from 'drizzle-orm'
import { HTTPError } from 'nitro/h3'
import { sysPasswordHistory, sysUser } from '~db/schema'
import { Component } from '~server/container/component'
import { resolve } from '~server/container/registry'
import { DAY_IN_MS } from '~server/core/constants'
import { ErrorEnum } from '~server/core/constants/enums'
import { bcryptCrypto, verifyBcrypt } from '~server/lib/hash'
import { SysConfigService } from '~server/modules/system/sys-config'

/** 密码策略 */
export interface IPasswordPolicy {
  /** 禁止复用最近 N 次密码，0 表示不保留历史 */
  historyCount: number
  /** 密码有效期（天），0 表示永不过期 */
  expireDays: number
}

/** 只需要查询/写入能力的执行器：兼容 `db` 与事务内的 `tx` */
type IDbExecutor = Pick<DrizzleDatabase, 'select' | 'delete' | 'insert'>

/** 未配置历史次数时的默认保留条数 */
const DEFAULT_HISTORY_COUNT = 5
/** 未配置有效期时的默认值，0 表示永不过期 */
const DEFAULT_EXPIRE_DAYS = 0

/** 解析非负整数配置，非法值回退默认 */
function toNonNegativeInt(value: string | undefined, fallback: number) {
  const parsed = Number(value)

  return Number.isInteger(parsed) && parsed >= 0
    ? parsed
    : fallback
}

/**
 * 密码策略：历史复用校验、有效期判定与历史记录裁剪
 *
 * `SysConfigService`（order 290）比本组件（order 110）晚初始化，因此只能运行期 `resolve`，
 * 不能放进 `asyncInit`。详见 `component.ts` 的 order 契约说明。
 */
export class PasswordPolicyService extends Component<{ db: Database }> {
  static override readonly key = 'passwordPolicy'
  static override readonly order = 110

  /** 读取密码历史与有效期配置，走参数缓存避免每次改密都查库 */
  async getPolicy(): Promise<IPasswordPolicy> {
    const [historyCount, expireDays] = await Promise.all([
      resolve(SysConfigService).getValue('sys.password.historyCount'),
      resolve(SysConfigService).getValue('sys.password.expireDays'),
    ])

    return {
      historyCount: toNonNegativeInt(historyCount, DEFAULT_HISTORY_COUNT),
      expireDays: toNonNegativeInt(expireDays, DEFAULT_EXPIRE_DAYS),
    }
  }

  /** 密码是否已超过有效期 */
  async isExpired(user: Pick<SysUser, 'createdAt' | 'passwordUpdatedAt'>): Promise<boolean> {
    const { expireDays } = await this.getPolicy()

    if (expireDays <= 0) {
      return false
    }

    // 历史数据没有密码更新时间时，以创建时间作为起点
    const updatedAt = user.passwordUpdatedAt ?? user.createdAt

    return Date.now() - new Date(updatedAt).getTime() > expireDays * DAY_IN_MS
  }

  /** 新密码不能与当前密码或最近 N 次历史密码相同 */
  async assertNotReused(user: Pick<SysUser, 'id' | 'password'>, newPassword: string): Promise<void> {
    const { historyCount } = await this.getPolicy()
    const passwordHashes = [user.password]

    if (historyCount > 0) {
      const histories = await this.deps.db.client
        .select({ passwordHash: sysPasswordHistory.passwordHash })
        .from(sysPasswordHistory)
        .where(eq(sysPasswordHistory.userId, user.id))
        .orderBy(desc(sysPasswordHistory.createdAt), desc(sysPasswordHistory.id))
        .limit(historyCount)

      passwordHashes.push(...histories.map(history => history.passwordHash))
    }

    for (const passwordHash of passwordHashes) {
      const isReused = await verifyBcrypt({
        password: newPassword,
        hash: passwordHash,
      })

      if (isReused) {
        throw new HTTPError({
          status: 400,
          message: ErrorEnum.label(ErrorEnum.PASSWORD_REUSED_ERROR),
        })
      }
    }
  }

  /**
   * 修改密码：校验复用策略后，在同一事务内更新密码并写入历史。
   *
   * 密码历史裁剪、新历史写入与密码更新必须原子完成，任一步失败整体回滚，
   * 避免历史已被清理但密码未生效。
   */
  async changePassword(options: {
    user: Pick<SysUser, 'id' | 'password'>
    newPassword: string
    updateBy?: string
  }): Promise<void> {
    const { user, newPassword, updateBy } = options

    await this.assertNotReused(user, newPassword)

    const password = await bcryptCrypto(newPassword)

    await this.deps.db.client.transaction(async (tx) => {
      await tx
        .update(sysUser)
        .set({
          password,
          passwordUpdatedAt: new Date(),
          ...(updateBy
            ? { updateBy }
            : {}),
        })
        .where(eq(sysUser.id, user.id))

      await this.recordChange(tx, user.id, user.password)
    })
  }

  /**
   * 记录旧密码并裁剪历史
   *
   * 使用调用方传入的数据库句柄：密码历史裁剪、新历史写入与用户密码更新必须在同一事务内，
   * 失败时一起回滚，避免历史已被清理但密码未生效。
   */
  async recordChange(executor: IDbExecutor, userId: string, oldPasswordHash: string): Promise<void> {
    const { historyCount } = await this.getPolicy()

    if (historyCount <= 0) {
      await executor
        .delete(sysPasswordHistory)
        .where(eq(sysPasswordHistory.userId, userId))
      return
    }

    const histories = await executor
      .select({ id: sysPasswordHistory.id })
      .from(sysPasswordHistory)
      .where(eq(sysPasswordHistory.userId, userId))
      .orderBy(desc(sysPasswordHistory.createdAt), desc(sysPasswordHistory.id))
    // 旧密码即将插入为最新一条，只保留最近 historyCount - 1 条旧记录
    const overflow = histories.slice(historyCount - 1)

    if (overflow.length > 0) {
      await executor
        .delete(sysPasswordHistory)
        .where(inArray(sysPasswordHistory.id, overflow.map(history => history.id)))
    }

    await executor
      .insert(sysPasswordHistory)
      .values({
        userId,
        passwordHash: oldPasswordHash,
      })
  }
}
