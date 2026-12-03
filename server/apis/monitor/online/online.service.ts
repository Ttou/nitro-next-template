import type { Database } from '~db/database'
/**
 * 在线用户服务，登录态数据取自 xlt-token 的会话存储。
 */
import type { FindMonitorOnlinePageReqDto, RemoveReqDto } from '~shared/dtos'
import { Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { StpLogic } from '@xlt-token/core'
import { and, inArray, like } from 'drizzle-orm'
import { omit } from 'es-toolkit'
import { sysUser } from '~db/schema'

/** 在线用户查询与强制下线 */
@Injectable()
export class MonitorOnlineService {
  constructor(
    @InjectDrizzle() private db: Database,
    private stp: StpLogic,
  ) {}

  /** 先从令牌存储按分页取在线登录 ID，再回查用户信息；total 为本次返回条数而非在线总数 */
  async findPage(dto: FindMonitorOnlinePageReqDto) {
    const { page, pageSize, ...rest } = dto
    const ids = await this.stp.getOnlineLoginIds({ page: page - 1, pageSize })

    const result = await this.db
      .select()
      .from(sysUser)
      .where(and(
        inArray(sysUser.id, ids),
        rest.userName
          ? like(sysUser.userName, `%${rest.userName}%`)
          : undefined,
        rest.nickName
          ? like(sysUser.nickName, `%${rest.nickName}%`)
          : undefined,
      ))

    return {
      page,
      pageSize,
      data: result.map(item => omit(item, ['password'])),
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
