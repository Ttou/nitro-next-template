import type { BaseEntity } from '~db/schema'
import type { IEntityDtoSchema } from './entity-constraint'
import { z } from 'zod'
import { dateTimeField, lazySchema } from '~shared/utils'

/**
 * 实体公共字段
 */
export const baseEntitySchema = lazySchema(() => ((z.object({
  id: z.string().describe('主键'),
  createBy: z.string().nullish().describe('创建人'),
  createdAt: dateTimeField('创建时间'),
  updateBy: z.string().nullish().describe('更新人'),
  updatedAt: dateTimeField('更新时间'),
})) satisfies IEntityDtoSchema<BaseEntity>))

export type IBaseEntityDto = z.infer<ReturnType<typeof baseEntitySchema>>
