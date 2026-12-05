import type { SysConfig } from '~db/schema'
import type { IEntityDtoSchema } from './entity-constraint'
import { z } from 'zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { defineSchema, enumField, lazySchema } from '~shared/utils'
import { baseEntitySchema } from './base'

/**
 * 系统配置
 */
export const sysConfigEntitySchema = lazySchema(() => ((defineSchema(baseEntitySchema().extend({
  configKey: z.string().describe('配置键值'),
  configName: z.string().describe('配置名称'),
  configValue: z.string().describe('配置值'),
  isBuiltin: enumField(YesOrNoEnumValues).describe('是否内置'),
  isAvailable: enumField(YesOrNoEnumValues).describe('是否可用'),
  isDelete: enumField(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullish().describe('备注'),
}), { id: 'ISysConfigEntityDto' })) satisfies IEntityDtoSchema<SysConfig>))

export type ISysConfigEntityDto = z.infer<ReturnType<typeof sysConfigEntitySchema>>
