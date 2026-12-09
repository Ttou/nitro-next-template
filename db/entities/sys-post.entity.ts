import type { Opt } from '@mikro-orm/core'
import type { IYesOrNoEnum } from '../../shared/enums/index.ts'
import { Collection } from '@mikro-orm/core'
import { Entity, Enum, ManyToMany, Property } from '@mikro-orm/decorators/legacy'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'
import { SysUserEntity } from './sys-user.entity.ts'

/**
 * 岗位表 sys_post：postKey 全局唯一；用户可被授予多个岗位。
 */
@Entity({ tableName: 'sys_post' })
export class SysPostEntity extends BaseEntity {
  /** 岗位标识，全局唯一 */
  @Property({ type: 'string', unique: true })
  postKey!: string

  @Property({ type: 'string' })
  postName!: string

  @Enum({
    items: () => YesOrNoEnumValues,
  })
  isAvailable!: IYesOrNoEnum

  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.NO,
  })
  isDelete!: Opt<IYesOrNoEnum>

  @Property({ type: 'string', nullable: true })
  remark?: string | null

  /** 被授予该岗位的用户 */
  @ManyToMany({
    entity: () => SysUserEntity,
    mappedBy: 'posts',
  })
  users = new Collection<SysUserEntity>(this)
}
