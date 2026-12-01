import { defineEntity, p } from '@mikro-orm/core'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 字典数据表 sys_dict_data：字典项按 dictType 归属某个字典类型。
 *
 * dictType + dictValue 唯一，既约束同一类型下字典值不可重复，也覆盖按类型查询的过滤场景。
 */
const SysDictDataEntitySchema = defineEntity({
  name: 'SysDictDataEntity',
  tableName: 'sys_dict_data',
  extends: BaseEntity,
  uniques: [
    {
      /** 同一字典类型下字典值唯一 */
      properties: ['dictType', 'dictValue'],
    },
  ],
  properties: {
    dictLabel: p.string(),
    dictValue: p.string(),
    dictType: p.string(),
    isAvailable: p.enum(YesOrNoEnumValues),
    isDelete: p.enum(YesOrNoEnumValues).default(YesOrNoEnum.NO),
    remark: p.string().nullable(),
  },
})

export class SysDictDataEntity extends SysDictDataEntitySchema.class {}

SysDictDataEntitySchema.setClass(SysDictDataEntity)
