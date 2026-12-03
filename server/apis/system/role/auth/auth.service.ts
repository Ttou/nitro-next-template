import type { Database } from '~db/database'
import type { AllocateUserForRoleReqDto, FindAllocatedUserPageForRoleReqDto, FindUnallocatedUserPageForRoleReqDto, UnallocateUserForRoleReqDto } from '~shared/dtos'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, count, eq, inArray, like, notInArray } from 'drizzle-orm'
import { relUserRole, sysRole, sysUser } from '~db/schema'
import { ErrorEnum } from '~server/enums'

/**
 * 系统角色权限服务：维护用户与角色的关联，
 * 查询结果统一排除密码字段
 */
@Injectable()
export class SystemRoleAuthService {
  constructor(
    @InjectDrizzle() private db: Database,
  ) {}

  /** id 为角色 ID，ids 为要加入该角色的用户 ID 集合（重复分配会去重） */
  async allocateUser(dto: AllocateUserForRoleReqDto) {
    const { id, ids } = dto

    const [role] = await this.db
      .select({ id: sysRole.id })
      .from(sysRole)
      .where(eq(sysRole.id, id))
      .limit(1)

    if (!role) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ROLE_NOT_FOUND_ERROR))
    }

    const users = await this.db
      .select({ id: sysUser.id })
      .from(sysUser)
      .where(inArray(sysUser.id, ids))

    if (users.length === 0) {
      return
    }

    await this.db
      .insert(relUserRole)
      .ignore()
      .values(users.map(user => ({ userId: user.id, roleId: id })))
  }

  /** id 为角色 ID，返回已关联该角色的用户 */
  async findAllocatedUserPage(dto: FindAllocatedUserPageForRoleReqDto) {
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
              roles: {
                id: { eq: rest.id },
              },
            },
          ],
        },
        columns: { password: false },
        with: { roles: true },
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
            .select({ userId: relUserRole.userId })
            .from(relUserRole)
            .where(eq(relUserRole.roleId, rest.id))),
        )),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  }

  /** 先查出已关联该角色的用户 ID 再从候选中排除 */
  async findUnallocatedUserPage(dto: FindUnallocatedUserPageForRoleReqDto) {
    const { page, pageSize, ...rest } = dto

    const allocatedUsers = await this.db
      .select({ userId: relUserRole.userId })
      .from(relUserRole)
      .where(eq(relUserRole.roleId, rest.id))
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
        with: { roles: true },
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

  /** id 为要移除的角色 ID，ids 为对应用户 ID 集合 */
  async unallocateUser(dto: UnallocateUserForRoleReqDto) {
    const { id, ids } = dto

    await this.db
      .delete(relUserRole)
      .where(and(
        eq(relUserRole.roleId, id),
        inArray(relUserRole.userId, ids),
      ))
  }
}
