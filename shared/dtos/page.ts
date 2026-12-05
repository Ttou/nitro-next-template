import { z } from 'zod'
import { defineSchema, lazySchema } from '~shared/utils'

/** 单页最大条数：没有上限时 `pageSize=1000000` 就能让单个请求占满内存与数据库 */
export const MAX_PAGE_SIZE = 200

/**
 * 分页请求传输对象
 *
 * `page` / `pageSize` 用 `.default()` 给出真实默认值：只有 `.meta({ default })` 时
 * OpenAPI 文档会宣称有默认值，运行时缺字段却直接 400，两者必须一致。
 */
export const pageReqSchema = lazySchema(() => z.object({
  page: z.coerce
    .number({ error: '页码必须是正整数' })
    .int({ error: '页码必须是正整数' })
    .min(1, { error: '页码必须是正整数' })
    .default(1)
    .describe('页码')
    .meta({ default: 1 }),
  pageSize: z.coerce
    .number({ error: '页长必须是正整数' })
    .int({ error: '页长必须是正整数' })
    .min(1, { error: '页长必须是正整数' })
    .max(MAX_PAGE_SIZE, { error: `页长不能超过${MAX_PAGE_SIZE}` })
    .default(20)
    .describe('页长')
    .meta({ default: 20 }),
}))

export type IPageReqDto = z.infer<ReturnType<typeof pageReqSchema>>

/**
 * 分页响应 schema
 *
 * 每个分页接口单独占一个组件，组件名即接口名，所以 id 由调用方传入
 *
 * @param id 组件名，与接口响应类型名保持一致
 * @param item 分页数据项 schema
 */
export function pageResSchema<Item extends z.ZodType>(id: string, item: Item) {
  return defineSchema(z.object({
    page: z.number().describe('页码'),
    pageSize: z.number().describe('页长'),
    total: z.number().describe('总数'),
    data: z.array(item).describe('分页数据'),
  }), { id })
}
