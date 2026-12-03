import type { SQL } from 'drizzle-orm'
/**
 * 仪表盘统计服务，汇总各业务实体数量与最近登录记录。
 */
import type { MySqlTable } from 'drizzle-orm/mysql-core'
import type { Database } from '~db/database'
import { Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { StpLogic } from '@xlt-token/core'
import dayjs from 'dayjs'
import { count, desc, eq, gte } from 'drizzle-orm'
import { sysDept, sysLoginLog, sysOperLog, sysPost, sysRole, sysStorageFile, sysUser } from '~db/schema'
import { YesOrNoEnum } from '~shared/enums'

/** 汇总运营概览数据 */
@Injectable()
export class DashboardService {
  constructor(
    @InjectDrizzle() private db: Database,
    private stp: StpLogic,
  ) {}

  /**
   * 并行统计用户、角色、部门、岗位与文件数量，以及在线人数和当日登录 / 操作次数；
   * 同时返回最近 8 条登录记录供概览列表展示。
   */
  async summary() {
    const startOfToday = dayjs().startOf('day').toDate()

    const [users, roles, depts, posts, storageFiles, onlineUsers, todayLogins, todayOpers, recentLogins] = await Promise.all([
      this.countRows(sysUser, eq(sysUser.isDelete, YesOrNoEnum.NO)),
      this.countRows(sysRole),
      this.countRows(sysDept),
      this.countRows(sysPost),
      this.countRows(sysStorageFile),
      this.stp.getOnlineCount(),
      this.countRows(sysLoginLog, gte(sysLoginLog.operateTime, startOfToday)),
      this.countRows(sysOperLog, gte(sysOperLog.operateTime, startOfToday)),
      this.db
        .select({
          id: sysLoginLog.id,
          userName: sysLoginLog.userName,
          ip: sysLoginLog.ip,
          location: sysLoginLog.location,
          status: sysLoginLog.status,
          operateTime: sysLoginLog.operateTime,
        })
        .from(sysLoginLog)
        .orderBy(desc(sysLoginLog.operateTime))
        .limit(8),
    ])

    return {
      totals: {
        users,
        roles,
        depts,
        posts,
        storageFiles,
        onlineUsers,
        todayLogins,
        todayOpers,
      },
      recentLogins,
    }
  }

  private async countRows(table: MySqlTable, where?: SQL) {
    const [row] = await this.db
      .select({
        value: count(),
      })
      .from(table)
      .where(where)

    return row?.value ?? 0
  }
}
