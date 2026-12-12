import type { FilterQuery } from '@mikro-orm/mysql'
import type { ApprovalCandidateQueryReqDto } from '~shared/dtos'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable } from '@nestjs/common'
import { SysUserEntity } from '~db/entities'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'

/** 候选列表上限：避免一次把全部启用用户返回给前端 */
const MAX_CANDIDATES = 50

/**
 * 审批人候选服务：自选、转交、加签、改派、委托统一从这里取候选人。
 *
 * 固定排除当前用户（禁止自审），支持账号 / 昵称关键字与数量上限。
 */
@Injectable()
export class ApprovalCandidateService {
  constructor(
    private readonly em: EntityManager,
    private readonly contextService: ContextService,
  ) {}

  async findCandidates(query?: ApprovalCandidateQueryReqDto) {
    const user = this.contextService.getCurrentUser()
    const keyword = query?.keyword?.trim()
    const where: FilterQuery<SysUserEntity> = {
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
      id: {
        $ne: user.id,
      },
      ...(keyword
        ? {
            $or: [
              {
                userName: {
                  $like: `%${keyword}%`,
                },
              },
              {
                nickName: {
                  $like: `%${keyword}%`,
                },
              },
            ],
          }
        : {}),
    }

    const candidates = await this.em.fork().find(SysUserEntity, where, {
      fields: [
        'id',
        'nickName',
      ],
      orderBy: {
        userName: 'asc',
      },
      limit: MAX_CANDIDATES,
    })

    return candidates.map(candidate => ({
      id: candidate.id,
      nickName: candidate.nickName,
    }))
  }
}
