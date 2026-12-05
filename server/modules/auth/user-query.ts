import type { SQL, SQLWrapper } from 'drizzle-orm'
import type { Database } from '~server/core/database'
import type { IFindSystemUserPageReqDto } from '~shared/dtos'
import type { DataScopeService, IUserTable } from './data-scope'
import { and, count, eq, inArray, like, notInArray, sql } from 'drizzle-orm'
import { relUserDept, sysUser } from '~db/schema'
import { Component } from '~server/container/component'
import { YesOrNoEnum } from '~shared/enums'

/** 用户查询：分页列表与授权页筛选条件 */
export class UserQueryService extends Component<{ db: Database, dataScope: DataScopeService }> {
  static override readonly key = 'userQuery'
  static override readonly order = 170

  /**
   * 分页查询用户，按当前登录人的数据权限过滤并支持部门筛选；findPage 与 export 共用
   *
   * 条件只构造一次，关系查询与 count 共用同一份逻辑：
   * 之前两边各写一遍，改动漏掉一处就会出现「列表有数据但 total 为 0」。
   * 关系查询会把表别名成 `d0`，所以条件按「传入哪张表就基于哪张表」构造。
   */
  async findPage(dto: IFindSystemUserPageReqDto) {
    const { page, pageSize, deptId, ...remainingFields } = dto
    const dataScope = await this.deps.dataScope.buildUserFilter()
    const db = this.deps.db.client

    // and() 在参数全空时返回 undefined，关系查询的 RAW 回调不接受，这里兜底成恒真条件
    const buildCondition = (table: IUserTable): SQL => and(
      remainingFields.userName
        ? like(table.userName, `%${remainingFields.userName}%`)
        : undefined,
      remainingFields.nickName
        ? like(table.nickName, `%${remainingFields.nickName}%`)
        : undefined,
      remainingFields.phone
        ? like(table.phone, `%${remainingFields.phone}%`)
        : undefined,
      remainingFields.email
        ? like(table.email, `%${remainingFields.email}%`)
        : undefined,
      remainingFields.sex
        ? eq(table.sex, remainingFields.sex)
        : undefined,
      remainingFields.isAvailable
        ? eq(table.isAvailable, remainingFields.isAvailable)
        : undefined,
      eq(table.isDelete, YesOrNoEnum.NO),
      dataScope(table) ?? undefined,
      deptId
        ? inArray(table.id, db
            .select({ userId: relUserDept.userId })
            .from(relUserDept)
            .where(eq(relUserDept.deptId, deptId)))
        : undefined,
    ) ?? sql`true`

    const [data, [totalRow]] = await Promise.all([
      db.query.sysUser.findMany({
        where: { RAW: buildCondition },
        columns: { password: false },
        with: { roles: true, depts: true, posts: true },
        // 排序必须稳定：没有它 MySQL 不保证分页顺序，翻页会出现重复或漏行
        orderBy: (table, { desc }) => [
          desc(table.createdAt),
        ],
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
      db
        .select({
          value: count(),
        })
        .from(sysUser)
        .where(buildCondition(sysUser)),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  }

  /**
   * 角色/岗位授权页的公共筛选条件：按账号昵称过滤 + 是否已关联
   *
   * 与列表查询同样返回「按表构造」的函数，列表与 count 复用同一份条件；
   * 必须带上软删过滤，否则已删除的账号仍会出现在授权候选列表里。
   */
  buildAllocatedCondition(options: {
    userName?: string
    nickName?: string
    /** 关联用户 ID 子查询 */
    allocatedUsers: SQLWrapper
    allocated: boolean
  }): (table: IUserTable) => SQL {
    const { userName, nickName, allocatedUsers, allocated } = options

    return (table: IUserTable): SQL => and(
      userName
        ? like(table.userName, `%${userName}%`)
        : undefined,
      nickName
        ? like(table.nickName, `%${nickName}%`)
        : undefined,
      eq(table.isDelete, YesOrNoEnum.NO),
      allocated
        ? inArray(table.id, allocatedUsers)
        : notInArray(table.id, allocatedUsers),
    ) ?? sql`true`
  }

  /**
   * 角色/岗位授权页的用户分页：按关联关系筛选并返回用户列表。
   *
   * 四个授权页的查询逻辑完全一致，仅关联表与返回的关系不同，统一在这里构造；
   * 条件只构造一次，列表与 count 共用，避免两边口径不一致。
   */
  async findGrantedUserPage(options: {
    page: number
    pageSize: number
    userName?: string
    nickName?: string
    allocatedUsers: SQLWrapper
    allocated: boolean
    relation: 'roles' | 'posts'
  }) {
    const { page, pageSize, userName, nickName, allocatedUsers, allocated, relation } = options
    const db = this.deps.db.client
    const buildCondition = this.buildAllocatedCondition({
      userName,
      nickName,
      allocatedUsers,
      allocated,
    })
    const findPageArgs = {
      where: { RAW: buildCondition },
      columns: { password: false as const },
      limit: pageSize,
      offset: (page - 1) * pageSize,
    }

    const [data, [totalRow]] = await Promise.all([
      relation === 'roles'
        ? db.query.sysUser.findMany({
            ...findPageArgs,
            with: { roles: true },
          })
        : db.query.sysUser.findMany({
            ...findPageArgs,
            with: { posts: true },
          }),
      db
        .select({
          value: count(),
        })
        .from(sysUser)
        .where(buildCondition(sysUser)),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  }
}
