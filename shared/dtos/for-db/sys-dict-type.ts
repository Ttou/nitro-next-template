import type { SysDictType } from '~db/schema'
import type { IEntityDtoSchema } from './entity-constraint'
import { z } from 'zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { defineSchema, enumField, lazySchema } from '~shared/utils'
import { baseEntitySchema } from './base'

/**
 * 系统字典类型
 */
export const sysDictTypeEntitySchema = lazySchema(() => ((defineSchema(baseEntitySchema().extend({
  dictName: z.string().describe('字典名称'),
  dictType: z.string().describe('字典类型'),
  isAvailable: enumField(YesOrNoEnumValues).describe('是否可用'),
  isDelete: enumField(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullish().describe('备注'),
}), { id: 'ISysDictTypeEntityDto' })) satisfies IEntityDtoSchema<SysDictType>))

export type ISysDictTypeEntityDto = z.infer<ReturnType<typeof sysDictTypeEntitySchema>>
