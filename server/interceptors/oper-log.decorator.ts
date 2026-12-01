import type { IOperLogBusinessTypeEnum } from '~shared/enums'
import { SetMetadata } from '@nestjs/common'

export interface OperLogMetadata {
  /** 操作模块，如「用户管理」 */
  title: string
  /** 业务类型 */
  businessType: IOperLogBusinessTypeEnum
}

/** 操作日志元数据的存储键，由拦截器通过 Reflector 读取 */
export const OPER_LOG_METADATA_KEY = 'OPER_LOG_METADATA_KEY'

/**
 * 标记需要记录操作日志的接口
 */
export function OperLog(metadata: OperLogMetadata) {
  return SetMetadata(OPER_LOG_METADATA_KEY, metadata)
}
