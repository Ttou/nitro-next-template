import type { SQL } from 'drizzle-orm'
import type {
  FindSystemConfigPageReqDto,
  FindSystemDictTypePageReqDto,
  FindSystemPostPageReqDto,
  FindSystemRolePageReqDto,
} from '~shared/dtos'
import { and, eq, gte, like, lte, sql } from 'drizzle-orm'
import { sysConfig, sysDictType, sysPost, sysRole } from '~db/schema'
import { YesOrNoEnum } from '~shared/enums'

/**
 * 列表与导出共用的筛选条件
 *
 * 两个接口的 DTO 相同，条件只在这里维护一份，避免改动漏掉一边后
 * 出现「列表和导出结果不一致」。
 */

type Filter<T> = Omit<T, 'page' | 'pageSize'>

export function buildConfigCondition(filter: Filter<FindSystemConfigPageReqDto>): SQL {
  const { configName, configKey, isBuiltin, beginTime, endTime } = filter

  return and(
    configName
      ? like(sysConfig.configName, `%${configName}%`)
      : undefined,
    configKey
      ? like(sysConfig.configKey, `%${configKey}%`)
      : undefined,
    isBuiltin
      ? eq(sysConfig.isBuiltin, isBuiltin)
      : undefined,
    beginTime
      ? and(gte(sysConfig.createdAt, new Date(beginTime)), endTime
          ? lte(sysConfig.createdAt, new Date(endTime))
          : undefined)
      : undefined,
    eq(sysConfig.isDelete, YesOrNoEnum.NO),
  ) ?? sql`true`
}

export function buildPostCondition(filter: Filter<FindSystemPostPageReqDto>): SQL {
  const { postName, postKey, isAvailable, beginTime, endTime } = filter

  return and(
    postName
      ? like(sysPost.postName, `%${postName}%`)
      : undefined,
    postKey
      ? like(sysPost.postKey, `%${postKey}%`)
      : undefined,
    isAvailable
      ? eq(sysPost.isAvailable, isAvailable)
      : undefined,
    beginTime
      ? and(gte(sysPost.createdAt, new Date(beginTime)), endTime
          ? lte(sysPost.createdAt, new Date(endTime))
          : undefined)
      : undefined,
    eq(sysPost.isDelete, YesOrNoEnum.NO),
  ) ?? sql`true`
}

/** 关系查询会把表别名，条件按传入的表构造 */
export function buildRoleCondition(filter: Filter<FindSystemRolePageReqDto>) {
  const { roleName, roleKey, isAvailable, beginTime, endTime } = filter

  return (table: typeof sysRole): SQL => and(
    roleName
      ? like(table.roleName, `%${roleName}%`)
      : undefined,
    roleKey
      ? like(table.roleKey, `%${roleKey}%`)
      : undefined,
    isAvailable
      ? eq(table.isAvailable, isAvailable)
      : undefined,
    beginTime
      ? and(gte(table.createdAt, new Date(beginTime)), endTime
          ? lte(table.createdAt, new Date(endTime))
          : undefined)
      : undefined,
    eq(table.isDelete, YesOrNoEnum.NO),
  ) ?? sql`true`
}

export function buildDictTypeCondition(filter: Filter<FindSystemDictTypePageReqDto>): SQL {
  const { dictName, dictType, isAvailable, beginTime, endTime } = filter

  return and(
    dictName
      ? like(sysDictType.dictName, `%${dictName}%`)
      : undefined,
    dictType
      ? like(sysDictType.dictType, `%${dictType}%`)
      : undefined,
    isAvailable
      ? eq(sysDictType.isAvailable, isAvailable)
      : undefined,
    beginTime
      ? and(gte(sysDictType.createdAt, new Date(beginTime)), endTime
          ? lte(sysDictType.createdAt, new Date(endTime))
          : undefined)
      : undefined,
    eq(sysDictType.isDelete, YesOrNoEnum.NO),
  ) ?? sql`true`
}
