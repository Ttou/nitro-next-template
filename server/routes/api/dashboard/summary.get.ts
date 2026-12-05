import type { SQL } from 'drizzle-orm'
import type { MySqlTable } from 'drizzle-orm/mysql-core'
import dayjs from 'dayjs'
import { count, desc, eq, gte } from 'drizzle-orm'
import { defineHandler } from 'nitro/h3'
import { sysDept, sysLoginLog, sysOperLog, sysPost, sysRole, sysStorageFile, sysUser } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { XltAuth } from '~server/container/infra/xlt'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { openAPIResponses } from '~server/lib/openapi'
import { findDashboardSummaryResSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

async function countRows(table: MySqlTable, where?: SQL) {
  const [row] = await resolve(Database).client.select({
    value: count(),
  }).from(table).where(where)

  return row?.value ?? 0
}

/** 汇总运营概览：实体数量、在线人数、当日登录/操作次数与最近 8 条登录记录 */
export default defineHandler({
  middleware: [
    AuthGuard.permission(PermissionEnum.DASHBOARD),
  ],
  meta: {
    openAPI: {
      operationId: 'Dashboard_summary',
      tags: ['Dashboard'],
      summary: '查询仪表盘统计概览',
      responses: openAPIResponses(findDashboardSummaryResSchema()),
    },
  },
  async handler() {
    const startOfToday = dayjs().startOf('day').toDate()
    const [users, roles, depts, posts, storageFiles, onlineUsers, todayLogins, todayOpers, recentLogins] = await Promise.all([
      countRows(sysUser, eq(sysUser.isDelete, YesOrNoEnum.NO)),
      countRows(sysRole, eq(sysRole.isDelete, YesOrNoEnum.NO)),
      countRows(sysDept, eq(sysDept.isDelete, YesOrNoEnum.NO)),
      countRows(sysPost, eq(sysPost.isDelete, YesOrNoEnum.NO)),
      countRows(sysStorageFile),
      resolve(XltAuth).instance.stpLogic.getOnlineCount(),
      countRows(sysLoginLog, gte(sysLoginLog.operateTime, startOfToday)),
      countRows(sysOperLog, gte(sysOperLog.operateTime, startOfToday)),
      resolve(Database).client.select({
        id: sysLoginLog.id,
        userName: sysLoginLog.userName,
        ip: sysLoginLog.ip,
        location: sysLoginLog.location,
        status: sysLoginLog.status,
        operateTime: sysLoginLog.operateTime,
      }).from(sysLoginLog).orderBy(desc(sysLoginLog.operateTime)).limit(8),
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
  },
})
