import type { SysDictData } from '~db/schema'
import type { IEntityDtoSchema } from './entity-constraint'
import { z } from 'zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { defineSchema, enumField, lazySchema } from '~shared/utils'
import { baseEntitySchema } from './base'

/**
 * 系统字典数据
 */
export const sysDictDataEntitySchema = lazySchema(() => ((defineSchema(baseEntitySchema().extend({
  dictLabel: z.string().describe('字典标签'),
  dictValue: z.string().describe('字典值'),
  dictType: z.string().describe('字典类型'),
  isAvailable: enumField(YesOrNoEnumValues).describe('是否可用'),
  isDelete: enumField(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullish().describe('备注'),
}), { id: 'ISysDictDataEntityDto' })) satisfies IEntityDtoSchema<SysDictData>))

export type ISysDictDataEntityDto = z.infer<ReturnType<typeof sysDictDataEntitySchema>>
