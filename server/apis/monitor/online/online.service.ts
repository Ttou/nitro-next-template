/**
 * 在线用户服务，登录态数据取自 xlt-token 的会话存储。
 */
import type { FindMonitorOnlinePageReqDto, RemoveReqDto } from '~shared/dtos'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable } from '@nestjs/common'
import { StpLogic } from '@xlt-token/core'
import { SysUserEntity } from '~db/entities'

/** 在线用户查询与强制下线 */
@Injectable()
export class MonitorOnlineService {
  constructor(
    private em: EntityManager,
    private stp: StpLogic,
  ) {}

  /** 先从令牌存储按分页取在线登录 ID，再回查用户信息；total 为本次返回条数而非在线总数 */
  async findPage(dto: FindMonitorOnlinePageReqDto) {
    const { page, pageSize, ...rest } = dto
    const ids = await this.stp.getOnlineLoginIds({ page: page - 1, pageSize })

    const result = await this.em.findAll(SysUserEntity, {
      where: {
        id: { $in: ids },
        userName: rest.userName
          ? { $like: `%${rest.userName}%` }
          : {},
        nickName: rest.nickName
          ? { $like: `%${rest.nickName}%` }
          : {},
      },
      exclude: ['password'],
    })

    return {
      page,
      pageSize,
      data: result,
      total: result.length,
    }
  }

  /** 逐个注销所选用户的全部会话 */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    for (const id of ids) {
      await this.stp.logoutByLoginId(id)
    }
  }
}
