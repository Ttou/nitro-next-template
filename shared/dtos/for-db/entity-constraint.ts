import type { z } from 'zod'

/**
 * 实体上要求 DTO 覆盖的普通字段
 *
 * Drizzle 的行类型不包含关联字段，直接用字符串键即可；
 * 用 `Extract<keyof E, string>` 过滤调内部符号
 */
export type IEntityScalarKeys<E> = Extract<keyof E, string>

/**
 * 实体 DTO 的 schema 约束
 *
 * 用法：`export const sysXxxEntitySchema = defineSchema(z.object({...}), { id: 'ISysXxxEntityDto' }) satisfies EntityDtoSchema<SysXxx>`
 * 实体新增/改名字段而 DTO 没跟上时，编译期直接报错。
 * 允许 DTO 比实体多字段（例如 `userAgentParsed` 这种派生字段）
 */
export type IEntityDtoSchema<E> = z.ZodObject<{
  // 可空列允许 DTO 用 nullish 声明：DTO 关注返回体形态，undefined 仅用于省略字段
  [K in IEntityScalarKeys<E>]: z.ZodType<E[K] | (null extends E[K] ? undefined : never)>
}>
