import { BadRequestException } from '@nestjs/common'
import { CronExpressionParser } from 'cron-parser'
import { ErrorEnum } from '~server/constants'

/** 校验 Cron 表达式，不合法时抛出 400 业务错误 */
export function assertValidCron(expression: string) {
  try {
    CronExpressionParser.parse(expression)
  }
  catch {
    throw new BadRequestException(ErrorEnum.label(ErrorEnum.JOB_CRON_INVALID_ERROR))
  }
}

/** 按 Cron 表达式计算下次执行时间；库中残留非法表达式时返回 undefined，不影响列表 */
export function nextRunAt(expression: string): Date | undefined {
  try {
    return CronExpressionParser.parse(expression).next().toDate()
  }
  catch {
    return undefined
  }
}
