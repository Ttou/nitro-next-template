/**
 * 登录日志 Excel 导出表定义。
 */
import { z } from 'zod'
import { defineExcel } from '~nestjs-modules/excel'
import { lazySchema } from '~shared/utils'

/**
 * 登录日志导出表
 */
export const exportMonitorLoginLogExcel = lazySchema(() => defineExcel({
  fileName: '登录日志.xlsx',
  schema: z.object({
    ip: z.string().describe('请求IP'),
    location: z.string().describe('请求地点'),
    status: z.number().describe('请求状态'),
    userName: z.string().describe('登录人账号'),
    userAgent: z.string().describe('用户代理'),
    errorMsg: z.string().describe('错误信息'),
    operateTime: z.date().describe('操作时间'),
    costTime: z.number().describe('耗时(ms)'),
  }),
}))
