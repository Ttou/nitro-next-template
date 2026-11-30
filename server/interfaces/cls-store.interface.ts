import type { ClsStore, Terminal } from 'nestjs-cls'
import type { SysUserEntityExcludeRelationDto } from '~shared/dtos'
import type { IDataScopeEnum } from '~shared/enums'
import { ClsKeyEnum } from '~server/enums'

export type ContextCurrentUser = Pick<SysUserEntityExcludeRelationDto, 'id' | 'userName'> & {
  roles: string[]
  permissions: string[]
  deptIds: string[]
  passwordExpired: boolean
  dataScopes: { scope: IDataScopeEnum, deptIds: string[] }[]
}

export interface ICtxClsStore extends ClsStore {
  [ClsKeyEnum.CURRENT_USER]: Terminal<ContextCurrentUser>
}
