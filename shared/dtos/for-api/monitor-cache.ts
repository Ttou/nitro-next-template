/**
 * 缓存监控接口的 DTO：缓存分页、按键查询与批量删除。
 */
import { z } from 'zod'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page'
import { optionalText, requiredText } from '~shared/dtos/zod'
import { defineSchema, lazySchema } from '~shared/utils'

export const findMonitorCachePageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  key: optionalText().describe('缓存键'),
}), { id: 'IFindMonitorCachePageReqDto' }))

export type IFindMonitorCachePageReqDto = z.infer<ReturnType<typeof findMonitorCachePageReqSchema>>

/**
 * 缓存分页项响应传输对象
 */
export const findMonitorCachePageItemResSchema = lazySchema(() => defineSchema(z.object({
  key: z.string().describe('缓存键'),
  ttl: z.number().nullable().describe('缓存过期时间（毫秒时间戳），永不过期时为 null'),
}), { id: 'IFindMonitorCachePageItemResDto' }))

export type IFindMonitorCachePageItemResDto = z.infer<ReturnType<typeof findMonitorCachePageItemResSchema>>

export const findMonitorCachePageResSchema = lazySchema(() => pageResSchema('IFindMonitorCachePageResDto', findMonitorCachePageItemResSchema()))

export type IFindMonitorCachePageResDto = z.infer<ReturnType<typeof findMonitorCachePageResSchema>>

// 查询参数需要内联的 object schema 才能被展开成逐个 query 参数，因此不设 id
export const findMonitorCacheByKeyReqSchema = lazySchema(() => z.object({
  cacheKey: requiredText('缓存键名不能为空').describe('缓存键名'),
}))

export type IFindMonitorCacheByKeyReqDto = z.infer<ReturnType<typeof findMonitorCacheByKeyReqSchema>>

export const removeMonitorCacheReqSchema = lazySchema(() => defineSchema(z.object({
  keys: z.array(
    z.string({ error: '缓存键必须是字符串' }),
    { error: '缓存键数组不能为空' },
  ).nonempty({ error: '缓存键数组不能为空' }).describe('缓存键数组'),
}), { id: 'IRemoveMonitorCacheReqDto' }))

export type IRemoveMonitorCacheReqDto = z.infer<ReturnType<typeof removeMonitorCacheReqSchema>>
