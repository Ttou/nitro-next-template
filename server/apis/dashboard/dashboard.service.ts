import dayjs from 'dayjs'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable } from '@nestjs/common'
import { StpLogic } from '@xlt-token/core'
import { SysDeptEntity, SysLoginLogEntity, SysOperLogEntity, SysPostEntity, SysRoleEntity, SysStorageFileEntity, SysUserEntity } from '~db/entities'
import { YesOrNoEnum } from '~shared/enums'

@Injectable()
export class DashboardService {
  constructor(
    private em: EntityManager,
    private stp: StpLogic,
  ) {}

  async summary() {
    const startOfToday = dayjs().startOf('day').toDate()

    const [users, roles, depts, posts, storageFiles, onlineUsers, todayLogins, todayOpers, recentLogins] = await Promise.all([
      this.em.count(SysUserEntity, { isDelete: YesOrNoEnum.NO }),
      this.em.count(SysRoleEntity),
      this.em.count(SysDeptEntity),
      this.em.count(SysPostEntity),
      this.em.count(SysStorageFileEntity),
      this.stp.getOnlineCount(),
      this.em.count(SysLoginLogEntity, { operateTime: { $gte: startOfToday } }),
      this.em.count(SysOperLogEntity, { operateTime: { $gte: startOfToday } }),
      this.em.find(SysLoginLogEntity, {}, {
        orderBy: { operateTime: 'desc' },
        limit: 8,
      }),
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
      recentLogins: recentLogins.map(({ id, userName, ip, location, status, operateTime }) => ({
        id,
        userName,
        ip,
        location,
        status,
        operateTime,
      })),
    }
  }
}
