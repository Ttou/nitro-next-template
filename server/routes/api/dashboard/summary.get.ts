import type { SQL } from 'drizzle-orm'
import type { MySqlTable } from 'drizzle-orm/mysql-core'
import dayjs from 'dayjs'
import { count, desc, eq, gte } from 'drizzle-orm'
import { defineHandler } from 'nitro/h3'
import { sysDept, sysLoginLog, sysOperLog, sysPost, sysRole, sysStorageFile, sysUser } from '~db/schema'
import { getXltInstance } from '~server/compat/auth'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findDashboardSummaryResSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

async function countRows(table: MySqlTable, where?: SQL) {
  const [row] = await db
    .select({
      value: count(),
    })
    .from(table)
    .where(where)

  return row?.value ?? 0
}

/** 汇总运营概览：实体数量、在线人数、当日登录/操作次数与最近 8 条登录记录 */
export default defineHandler({
  middleware: [
    requireLogin(),
    permission(PermissionEnum.DASHBOARD),
  ],
  meta: {
    openAPI: {
      operationId: 'DashboardController_summary',
      tags: ['Dashboard'],
      summary: '查询仪表盘统计概览',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findDashboardSummaryResSchema()),
        },
      },
    },
  },
  async handler() {
    const startOfToday = dayjs().startOf('day').toDate()
    const [users, roles, depts, posts, storageFiles, onlineUsers, todayLogins, todayOpers, recentLogins] = await Promise.all([
      countRows(sysUser, eq(sysUser.isDelete, YesOrNoEnum.NO)),
      countRows(sysRole),
      countRows(sysDept),
      countRows(sysPost),
      countRows(sysStorageFile),
      getXltInstance().stpLogic.getOnlineCount(),
      countRows(sysLoginLog, gte(sysLoginLog.operateTime, startOfToday)),
      countRows(sysOperLog, gte(sysOperLog.operateTime, startOfToday)),
      db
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
  },
})
