import type { Database } from '~db/database'
import type { AllocateUserForPostReqDto, FindAllocatedUserPageForPostReqDto, FindUnallocatedUserPageForPostReqDto, UnallocateUserForPostReqDto } from '~shared/dtos'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, count, eq, inArray, like, notInArray } from 'drizzle-orm'
import { relUserPost, sysPost, sysUser } from '~db/schema'
import { ErrorEnum } from '~server/enums'

/**
 * 系统岗位权限服务：维护用户与岗位的关联，
 * 查询结果统一排除密码字段
 */
@Injectable()
export class SystemPostAuthService {
  constructor(
    @InjectDrizzle() private db: Database,
  ) {}

  /** id 为岗位 ID，ids 为要加入该岗位的用户 ID 集合（重复分配会去重） */
  async allocateUser(dto: AllocateUserForPostReqDto) {
    const { id, ids } = dto

    const [post] = await this.db
      .select({ id: sysPost.id })
      .from(sysPost)
      .where(eq(sysPost.id, id))
      .limit(1)

    if (!post) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.POST_NOT_FOUND_ERROR))
    }

    const users = await this.db
      .select({ id: sysUser.id })
      .from(sysUser)
      .where(inArray(sysUser.id, ids))

    if (users.length === 0) {
      return
    }

    await this.db
      .insert(relUserPost)
      .ignore()
      .values(users.map(user => ({ userId: user.id, postId: id })))
  }

  /** id 为岗位 ID，返回已关联该岗位的用户 */
  async findAllocatedUserPage(dto: FindAllocatedUserPageForPostReqDto) {
    const { page, pageSize, ...rest } = dto

    const [data, [totalRow]] = await Promise.all([
      this.db.query.sysUser.findMany({
        where: {
          AND: [
            rest.userName
              ? {
                  userName: { like: `%${rest.userName}%` },
                }
              : {},
            rest.nickName
              ? {
                  nickName: { like: `%${rest.nickName}%` },
                }
              : {},
            {
              posts: {
                id: { eq: rest.id },
              },
            },
          ],
        },
        columns: { password: false },
        with: { posts: true },
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
      this.db
        .select({
          value: count(),
        })
        .from(sysUser)
        .where(and(
          rest.userName
            ? like(sysUser.userName, `%${rest.userName}%`)
            : undefined,
          rest.nickName
            ? like(sysUser.nickName, `%${rest.nickName}%`)
            : undefined,
          inArray(sysUser.id, this.db
            .select({ userId: relUserPost.userId })
            .from(relUserPost)
            .where(eq(relUserPost.postId, rest.id))),
        )),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  }

  /** 先查出已关联该岗位的用户 ID 再从候选中排除，大用户量下可考虑改为子查询 */
  async findUnallocatedUserPage(dto: FindUnallocatedUserPageForPostReqDto) {
    const { page, pageSize, ...rest } = dto

    const allocatedUsers = await this.db
      .select({ userId: relUserPost.userId })
      .from(relUserPost)
      .where(eq(relUserPost.postId, rest.id))
    const allocatedIds = allocatedUsers.map(item => item.userId)

    const [data, [totalRow]] = await Promise.all([
      this.db.query.sysUser.findMany({
        where: {
          AND: [
            allocatedIds.length > 0
              ? {
                  id: { notIn: allocatedIds },
                }
              : {},
            rest.userName
              ? {
                  userName: { like: `%${rest.userName}%` },
                }
              : {},
            rest.nickName
              ? {
                  nickName: { like: `%${rest.nickName}%` },
                }
              : {},
          ],
        },
        columns: { password: false },
        with: { posts: true },
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
      this.db
        .select({
          value: count(),
        })
        .from(sysUser)
        .where(and(
          allocatedIds.length > 0
            ? notInArray(sysUser.id, allocatedIds)
            : undefined,
          rest.userName
            ? like(sysUser.userName, `%${rest.userName}%`)
            : undefined,
          rest.nickName
            ? like(sysUser.nickName, `%${rest.nickName}%`)
            : undefined,
        )),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  }

  /** id 为要移除的岗位 ID，ids 为对应用户 ID 集合 */
  async unallocateUser(dto: UnallocateUserForPostReqDto) {
    const { id, ids } = dto

    await this.db
      .delete(relUserPost)
      .where(and(
        eq(relUserPost.postId, id),
        inArray(relUserPost.userId, ids),
      ))
  }
}
