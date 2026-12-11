import type { IApprovalNodeSnapshot } from '~shared/types'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysUserEntity } from '~db/entities'
import { ApprovalApproverTypeEnum, YesOrNoEnum } from '~shared/enums'

/**
 * 审批人解析：把模板节点的规则解析成具体用户。
 *
 * P0 支持「指定用户」与「指定角色」；「部门主管」需要部门负责人字段（当前 sys_dept 没有），
 * 「发起人自选」属于 P2，两者都直接报错，避免生成无人可审的实例。
 * 解析结果会过滤停用与已删除的用户。
 */
@Injectable()
export class ApprovalApproverService {
  constructor(private readonly em: EntityManager) {}

  /** 解析节点审批人，去重后返回用户 ID；为空表示节点无人可审 */
  async resolve(node: IApprovalNodeSnapshot): Promise<string[]> {
    switch (node.approverType) {
      case ApprovalApproverTypeEnum.USER:
        return await this.resolveByUsers(node.approverValues)
      case ApprovalApproverTypeEnum.ROLE:
        return await this.resolveByRoles(node.approverValues)
      case ApprovalApproverTypeEnum.DEPT_LEADER:
        throw new BadRequestException('「部门主管审批」暂未支持：部门还没有负责人字段，请改用指定用户或指定角色')
      case ApprovalApproverTypeEnum.SELF_SELECT:
        throw new BadRequestException('「发起人自选审批人」属于 P2，当前模板不能使用该审批人类型')
    }
  }

  private async resolveByUsers(userIds: string[]): Promise<string[]> {
    const ids = userIds.filter(Boolean)

    if (ids.length === 0) {
      return []
    }

    const users = await this.em.fork().find(SysUserEntity, {
      id: { $in: ids },
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    }, {
      fields: ['id'],
    })

    return [
      ...new Set(users.map(user => user.id)),
    ]
  }

  private async resolveByRoles(roleIds: string[]): Promise<string[]> {
    const ids = roleIds.filter(Boolean)

    if (ids.length === 0) {
      return []
    }

    const users = await this.em.fork().find(SysUserEntity, {
      roles: {
        id: { $in: ids },
      },
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    }, {
      fields: ['id'],
    })

    return [
      ...new Set(users.map(user => user.id)),
    ]
  }
}
