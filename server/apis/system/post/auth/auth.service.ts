import type { AllocateUserForPostReqDto, FindAllocatedUserPageForPostReqDto, FindUnallocatedUserPageForPostReqDto, UnallocateUserForPostReqDto } from '~shared/dtos'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable } from '@nestjs/common'
import { SysPostEntity, SysUserEntity } from '~db/entities'

/**
 * 系统岗位权限服务：维护用户与岗位的关联，
 * 查询结果统一排除密码字段
 */
@Injectable()
export class SystemPostAuthService {
  constructor(
    private em: EntityManager,
  ) {}

  /** id 为岗位 ID，ids 为要加入该岗位的用户 ID 集合（重复分配会去重） */
  async allocateUser(dto: AllocateUserForPostReqDto) {
    const { id, ids } = dto

    const post = await this.em.findOne(SysPostEntity, {
      id: { $eq: id },
    })
    const users = await this.em.find(SysUserEntity, {
      id: { $in: ids },
    }, {
      populate: ['posts'],
    })

    for (const user of users) {
      user.posts.add(post!)
    }

    await this.em.persist(users).flush()
  }

  /** id 为岗位 ID，返回已关联该岗位的用户 */
  async findAllocatedUserPage(dto: FindAllocatedUserPageForPostReqDto) {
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
          posts: {
            id: { $eq: rest.id },
          },
        },
      ],
    }, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      populate: ['posts'],
      exclude: ['password'],
    })

    return { page, pageSize, data, total }
  }

  /** 先查出已关联该岗位的用户 ID 再从候选中排除，大用户量下可考虑改为子查询 */
  async findUnallocatedUserPage(dto: FindUnallocatedUserPageForPostReqDto) {
    const { page, pageSize, ...rest } = dto

    const allocatedUsers = await this.em.find(SysUserEntity, {
      posts: {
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
      populate: ['posts'],
      exclude: ['password'],
    })

    return { page, pageSize, data, total }
  }

  /** id 为要移除的岗位 ID，ids 为对应用户 ID 集合 */
  async unallocateUser(dto: UnallocateUserForPostReqDto) {
    const { id, ids } = dto

    const users = await this.em.find(SysUserEntity, {
      id: { $in: ids },
    }, {
      populate: ['posts'],
    })

    for (const user of users) {
      user.posts.remove(item => item.id === id)
    }

    await this.em.persist(users).flush()
  }
}
