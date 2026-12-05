/**
 * 登录日志接口的 DTO：分页查询请求与响应。
 */
import type { z } from 'zod'
import { sysLoginLogEntitySchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page'
import { dateText, optionalText } from '~shared/dtos/zod'
import { defineSchema, lazySchema } from '~shared/utils'

/**
 * 分页查询登录日志请求
 */
export const findMonitorLoginLogPageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  userName: optionalText().describe('用户名'),
  nickName: optionalText().describe('昵称'),
  beginTime: dateText('开始时间格式不正确').nullish().transform(value => value ?? undefined).describe('开始时间'),
  endTime: dateText('结束时间格式不正确').nullish().transform(value => value ?? undefined).describe('结束时间'),
}), { id: 'IFindMonitorLoginLogPageReqDto' }))

export type IFindMonitorLoginLogPageReqDto = z.infer<ReturnType<typeof findMonitorLoginLogPageReqSchema>>

export const findMonitorLoginLogPageResSchema = lazySchema(() => pageResSchema('IFindMonitorLoginLogPageResDto', sysLoginLogEntitySchema()))

export type IFindMonitorLoginLogPageResDto = z.infer<ReturnType<typeof findMonitorLoginLogPageResSchema>>
