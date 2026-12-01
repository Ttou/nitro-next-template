/**
 * 操作日志 Excel 导出表定义。
 */
import { z } from 'zod'
import { defineExcel } from '~nestjs-modules/excel'
import { OperLogBusinessTypeEnum } from '~shared/enums'
import { enumLabelField, lazySchema } from '~shared/utils'

/**
 * 操作日志导出表
 */
export const exportMonitorOperLogExcel = lazySchema(() => defineExcel({
  fileName: '操作日志.xlsx',
  schema: z.object({
    title: z.string().describe('操作模块'),
    businessType: enumLabelField(OperLogBusinessTypeEnum).describe('业务类型'),
    method: z.string().describe('操作方法'),
    requestMethod: z.string().describe('请求方式'),
    operName: z.string().describe('操作人'),
    operUrl: z.string().describe('请求地址'),
    operIp: z.string().describe('请求IP'),
    location: z.string().describe('请求地点'),
    status: z.number().describe('请求状态'),
    operParam: z.string().describe('请求参数'),
    errorMsg: z.string().describe('错误信息'),
    operateTime: z.date().describe('操作时间'),
    costTime: z.number().describe('耗时(ms)'),
  }),
}))
