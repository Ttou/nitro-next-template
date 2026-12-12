import type { IApprovalNodeSnapshot } from '~shared/types'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable } from '@nestjs/common'
import { SysDeptEntity, SysUserEntity } from '~db/entities'
import { ApprovalApproverTypeEnum, YesOrNoEnum } from '~shared/enums'

/**
 * 审批人解析：把模板节点的规则解析成具体用户。
 *
 * 支持「指定用户」「指定角色」「发起人自选」「部门主管」；
 * 「发起人自选」的 approverValues 在提交时由申请人选择并冻结进快照，
 * 「部门主管」的 approverValues 在提交时按发起人部门逐级向上查找负责人后写入快照，
 * 因此这里统一按用户 ID 解析。解析结果会过滤停用与已删除的用户。
 */
@Injectable()
export class ApprovalApproverService {
  constructor(private readonly em: EntityManager) {}

  /** 解析节点审批人，去重后返回用户 ID；为空表示节点无人可审 */
  async resolve(node: IApprovalNodeSnapshot): Promise<string[]> {
    switch (node.approverType) {
      case ApprovalApproverTypeEnum.USER:
      case ApprovalApproverTypeEnum.SELF_SELECT:
      case ApprovalApproverTypeEnum.DEPT_LEADER:
        return await this.resolveByUsers(node.approverValues)
      case ApprovalApproverTypeEnum.ROLE:
        return await this.resolveByRoles(node.approverValues)
    }
  }

  /**
   * 查找发起人部门的负责人：本部门没有负责人时沿 parentId 逐级向上。
   *
   * `excludeUserId` 用于跳过发起人本人，避免发起人成为自己的审批人；
   * 只用于提交 / 周期发起时冻结进快照，模板节点本身不存具体用户。
   */
  async resolveDeptLeader(deptId?: string | null, excludeUserId?: string | null): Promise<string[]> {
    if (!deptId) {
      return []
    }

    const em = this.em.fork()
    let currentId: string | null | undefined = deptId

    for (let depth = 0; depth < 20 && currentId; depth += 1) {
      const dept: SysDeptEntity | null = await em.findOne(SysDeptEntity, {
        id: currentId,
        isDelete: YesOrNoEnum.NO,
      })

      if (!dept) {
        return []
      }

      if (dept.leaderUserId && dept.leaderUserId !== excludeUserId) {
        const leaders = await this.resolveByUsers([
          dept.leaderUserId,
        ])

        if (leaders.length > 0) {
          return leaders
        }
      }

      currentId = dept.parentId
    }

    return []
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
