/**
 * 在线用户接口的 DTO：分页查询请求、分页项与分页响应。
 */
import type { z } from 'zod'
import { sysUserEntityNoPasswordSchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page'
import { optionalText } from '~shared/dtos/zod'
import { defineSchema, lazySchema } from '~shared/utils'

/**
 * 分页查询在线用户请求
 */
export const findMonitorOnlinePageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  userName: optionalText().describe('用户名'),
  nickName: optionalText().describe('昵称'),
}), { id: 'IFindMonitorOnlinePageReqDto' }))

export type IFindMonitorOnlinePageReqDto = z.infer<ReturnType<typeof findMonitorOnlinePageReqSchema>>

/**
 * 在线用户分页项响应传输对象
 */
export const findMonitorOnlinePageItemResSchema = lazySchema(() => defineSchema(sysUserEntityNoPasswordSchema(), { id: 'IFindMonitorOnlinePageItemResDto' }))

export type IFindMonitorOnlinePageItemResDto = z.infer<ReturnType<typeof findMonitorOnlinePageItemResSchema>>

export const findMonitorOnlinePageResSchema = lazySchema(() => pageResSchema('IFindMonitorOnlinePageResDto', findMonitorOnlinePageItemResSchema()))

export type IFindMonitorOnlinePageResDto = z.infer<ReturnType<typeof findMonitorOnlinePageResSchema>>
