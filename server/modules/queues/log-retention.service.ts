import type { IConfig } from '~server/config'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable, Logger } from '@nestjs/common'
import { SysLoginLogEntity, SysOperLogEntity } from '~db/entities'
import { ConfigService } from '~server/config'

/** 一天的毫秒数，用于把保留天数换算为时间边界 */
const DAY_IN_MS = 24 * 60 * 60 * 1000

/** 单次清理的统计结果 */
export interface LogRetentionSweepResult {
  /** 保留天数 */
  retentionDays: number
  /** 删除边界，早于该时间的日志被清理 */
  cutoff: Date
  /** 删除的登录日志条数 */
  deletedLoginLogs: number
  /** 删除的操作日志条数 */
  deletedOperLogs: number
}

/**
 * 日志自动清理
 *
 * 按保留天数删除登录日志与操作日志。日志表只追加，长期运行会持续膨胀，
 * 因此由调度器定期按 `operateTime` 切掉过期数据。
 */
@Injectable()
export class LogRetentionService {
  private readonly logger = new Logger(LogRetentionService.name)

  constructor(
    private readonly configService: ConfigService,
    private readonly em: EntityManager,
  ) {}

  async sweep(): Promise<LogRetentionSweepResult | undefined> {
    const { enabled, retentionDays } = this.configService
      .getOrThrow<IConfig['log-retention']>('log-retention')

    // 也可通过队列手动触发，未启用时也要守住
    if (!enabled) {
      this.logger.warn('日志自动清理未启用（log-retention.enabled），跳过本次执行')
      return
    }

    const cutoff = new Date(Date.now() - retentionDays * DAY_IN_MS)
    const em = this.em.fork()

    const deletedLoginLogs = await em.nativeDelete(SysLoginLogEntity, {
      operateTime: { $lt: cutoff },
    })
    const deletedOperLogs = await em.nativeDelete(SysOperLogEntity, {
      operateTime: { $lt: cutoff },
    })

    this.logger.log(
      `日志清理完成：登录日志 ${deletedLoginLogs} 条、操作日志 ${deletedOperLogs} 条，保留 ${retentionDays} 天`,
    )

    return {
      retentionDays,
      cutoff,
      deletedLoginLogs,
      deletedOperLogs,
    }
  }
}
