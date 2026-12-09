import type { Opt } from '@mikro-orm/core'
import type { IYesOrNoEnum } from '../../shared/enums/index.ts'
import { Entity, Enum, Property, Unique } from '@mikro-orm/decorators/legacy'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 字典数据表 sys_dict_data：字典项按 dictType 归属某个字典类型。
 *
 * dictType + dictValue 唯一，既约束同一类型下字典值不可重复，也覆盖按类型查询的过滤场景。
 */
@Entity({ tableName: 'sys_dict_data' })
@Unique({
  properties: ['dictType', 'dictValue'],
})
export class SysDictDataEntity extends BaseEntity {
  @Property({ type: 'string' })
  dictLabel!: string

  @Property({ type: 'string' })
  dictValue!: string

  @Property({ type: 'string' })
  dictType!: string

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
}
