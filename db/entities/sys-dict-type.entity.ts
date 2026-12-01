import { defineEntity, p } from '@mikro-orm/core'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 字典类型表 sys_dict_type：定义一个字典，字典数据通过 dictType 关联到它。
 */
const SysDictTypeEntitySchema = defineEntity({
  name: 'SysDictTypeEntity',
  tableName: 'sys_dict_type',
  extends: BaseEntity,
  properties: {
    dictName: p.string(),
    /** 字典类型键，字典数据与业务代码通过它引用该字典 */
    dictType: p.string().unique(),
    isAvailable: p.enum(YesOrNoEnumValues),
    isDelete: p.enum(YesOrNoEnumValues).default(YesOrNoEnum.NO),
    remark: p.string().nullable(),
  },
})

export class SysDictTypeEntity extends SysDictTypeEntitySchema.class {}

SysDictTypeEntitySchema.setClass(SysDictTypeEntity)
