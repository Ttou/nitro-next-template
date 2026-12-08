import type { AllocateUserForRoleReqDto, FindAllocatedUserPageForRoleReqDto, FindUnallocatedUserPageForRoleReqDto, UnallocateUserForRoleReqDto } from '~shared/dtos'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable } from '@nestjs/common'
import { SysRoleEntity, SysUserEntity } from '~db/entities'

/**
 * 系统角色权限服务：维护用户与角色的关联，
 * 查询结果统一排除密码字段
 */
@Injectable()
export class SystemRoleAuthService {
  constructor(
    private em: EntityManager,
  ) {}

  /** id 为角色 ID，ids 为要加入该角色的用户 ID 集合（重复分配会去重） */
  async allocateUser(dto: AllocateUserForRoleReqDto) {
    const { id, ids } = dto

    const role = await this.em.findOne(SysRoleEntity, {
      id: { $eq: id },
    })
    const users = await this.em.find(SysUserEntity, {
      id: { $in: ids },
    }, {
      populate: ['roles'],
    })

    for (const user of users) {
      user.roles.add(role!)
    }

    await this.em.persist(users).flush()
  }

  /** id 为角色 ID，返回已关联该角色的用户 */
  async findAllocatedUserPage(dto: FindAllocatedUserPageForRoleReqDto) {
    const { page, pageSize, ...rest } = dto

    const [data, total] = await this.em.findAndCount(SysUserEntity, {
      $and: [
        {
          userName: rest.userName
            ? { $like: `%${rest.userName}%` }
            : {},
        },
        {
          nickName: rest.nickName
            ? { $like: `%${rest.nickName}%` }
            : {},
        },
        {
          roles: {
            id: { $eq: rest.id },
          },
        },
      ],
    }, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      populate: ['roles'],
      exclude: ['password'],
    })

    return { page, pageSize, data, total }
  }

  /** 先查出已关联该角色的用户 ID 再从候选中排除 */
  async findUnallocatedUserPage(dto: FindUnallocatedUserPageForRoleReqDto) {
    const { page, pageSize, ...rest } = dto

    const allocatedUsers = await this.em.find(SysUserEntity, {
      roles: {
        id: { $eq: rest.id },
      },
    })

    const [data, total] = await this.em.findAndCount(SysUserEntity, {
      $and: [
        {
          id: {
            $nin: allocatedUsers.map(item => item.id),
          },
        },
        {
          userName: rest.userName
            ? { $like: `%${rest.userName}%` }
            : {},
        },
        {
          nickName: rest.nickName
            ? { $like: `%${rest.nickName}%` }
            : {},
        },
      ],
    }, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      populate: ['roles'],
      exclude: ['password'],
    })

    return { page, pageSize, data, total }
  }

  /** id 为要移除的角色 ID，ids 为对应用户 ID 集合 */
  async unallocateUser(dto: UnallocateUserForRoleReqDto) {
    const { id, ids } = dto

    const users = await this.em.find(SysUserEntity, {
      id: { $in: ids },
    }, {
      populate: ['roles'],
    })

    for (const user of users) {
      user.roles.remove(item => item.id === id)
    }

    await this.em.persist(users).flush()
  }
}
