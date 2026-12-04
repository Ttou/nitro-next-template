import type { FindSystemUserPageReqDto } from '~shared/dtos'
import { and, count, eq, inArray, like } from 'drizzle-orm'
import { relUserDept, sysUser } from '~db/schema'
import { db } from '~server/compat/db'
import { getUserDataScopeFilter } from '~server/runtime/data-scope'
import { YesOrNoEnum } from '~shared/enums'

/** 分页查询用户，按当前登录人的数据权限过滤并支持部门筛选；findPage 与 export 共用 */
export async function findUsersPage(dto: FindSystemUserPageReqDto) {
  const { page, pageSize, deptId, ...rest } = dto
  const dataScopeFilter = await getUserDataScopeFilter()

  const [data, [totalRow]] = await Promise.all([
    db.query.sysUser.findMany({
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
          rest.phone
            ? {
                phone: { like: `%${rest.phone}%` },
              }
            : {},
          rest.email
            ? {
                email: { like: `%${rest.email}%` },
              }
            : {},
          rest.sex
            ? {
                sex: { eq: rest.sex },
              }
            : {},
          rest.isAvailable
            ? {
                isAvailable: { eq: rest.isAvailable },
              }
            : {},
          { isDelete: YesOrNoEnum.NO },
          ...(dataScopeFilter
            ? [
                { RAW: dataScopeFilter },
              ]
            : []),
          ...(deptId
            ? [
                {
                  depts: {
                    id: { eq: deptId },
                  },
                },
              ]
            : []),
        ],
      },
      columns: { password: false },
      with: { roles: true, depts: true, posts: true },
      limit: pageSize,
      offset: (page - 1) * pageSize,
    }),
    db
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
        rest.phone
          ? like(sysUser.phone, `%${rest.phone}%`)
          : undefined,
        rest.email
          ? like(sysUser.email, `%${rest.email}%`)
          : undefined,
        rest.sex
          ? eq(sysUser.sex, rest.sex)
          : undefined,
        rest.isAvailable
          ? eq(sysUser.isAvailable, rest.isAvailable)
          : undefined,
        eq(sysUser.isDelete, YesOrNoEnum.NO),
        dataScopeFilter ?? undefined,
        deptId
          ? inArray(sysUser.id, db
              .select({ userId: relUserDept.userId })
              .from(relUserDept)
              .where(eq(relUserDept.deptId, deptId)))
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
