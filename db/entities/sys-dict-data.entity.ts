import { defineEntity, p } from '@mikro-orm/core'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 字典数据表 sys_dict_data：字典项按 dictType 归属某个字典类型。
 *
 * dictType + dictValue 建联合索引，供按类型查询与取值过滤。
 */
const SysDictDataEntitySchema = defineEntity({
  name: 'SysDictDataEntity',
  tableName: 'sys_dict_data',
  extends: BaseEntity,
  indexes: [
    {
      /** 按字典类型查询字典项时走该联合索引 */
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
