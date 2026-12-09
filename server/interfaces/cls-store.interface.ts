import type { ClsStore, Terminal } from 'nestjs-cls'
import type { SysUserEntityExcludeRelationDto } from '~shared/dtos'
import type { IDataScopeEnum } from '~shared/enums'
import { ClsKeyEnum } from '~server/constants'

/**
 * 请求上下文中缓存的当前用户快照，避免重复查库
 */
export type ContextCurrentUser = Pick<SysUserEntityExcludeRelationDto, 'id' | 'userName'> & {
  /** 角色标识集合，用于权限判断 */
  roles: string[]
  /** 权限标识集合，形如 `system:user:add` */
  permissions: string[]
  /** 用户可见的部门 ID 集合 */
  deptIds: string[]
  /** 密码是否已过期，过期时仅放行改密等白名单接口 */
  passwordExpired: boolean
  /** 数据权限范围，按角色维度记录可访问的部门 */
  dataScopes: { scope: IDataScopeEnum, deptIds: string[] }[]
}

/**
 * 扩展后的 CLS 存储结构，声明框架内置键之外的自定义键
 */
export interface ICtxClsStore extends ClsStore {
  [ClsKeyEnum.CURRENT_USER]: Terminal<ContextCurrentUser>
}
