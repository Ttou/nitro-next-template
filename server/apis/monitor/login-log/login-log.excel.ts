/**
 * 登录日志 Excel 导出表定义。
 */
import { ExcelColumn, ExcelFile } from '~nestjs-modules/excel'

/**
 * 登录日志导出表
 */
@ExcelFile({
  fileName: '登录日志.xlsx',
})
export class ExportMonitorLoginLogSerDto {
  @ExcelColumn({ header: '请求IP' })
  ip: string

  @ExcelColumn({ header: '请求地点' })
  location: string

  @ExcelColumn({ header: '请求状态' })
  status: number

  @ExcelColumn({ header: '登录人账号' })
  userName: string

  @ExcelColumn({ header: '用户代理' })
  userAgent: string

  @ExcelColumn({ header: '错误信息' })
  errorMsg: string

  @ExcelColumn({ header: '操作时间' })
  operateTime: Date

  @ExcelColumn({ header: '耗时(ms)' })
  costTime: number

  constructor(partial: any) {
    Object.assign(this, partial)
  }
}

/**
 * 登录日志导出表
 */
export const exportMonitorLoginLogExcel = () => ExportMonitorLoginLogSerDto
