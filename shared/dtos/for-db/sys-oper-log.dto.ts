import type { SysOperLogEntity } from '~db/entities/sys-oper-log.entity'
import type { IOperLogBusinessTypeEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { OperLogBusinessTypeEnumMap } from '~shared/enums'

/**
 * 系统操作日志
 */
export class SysOperLogEntityDto implements EntityDtoInstance<SysOperLogEntity> {
  @ApiProperty({ description: '主键' })
  id!: string

  @ApiProperty({ description: '操作模块' })
  title!: string

  @ApiProperty({ description: '业务类型', enum: OperLogBusinessTypeEnumMap })
  businessType!: IOperLogBusinessTypeEnum

  @ApiProperty({ description: '操作方法' })
  method!: string

  @ApiProperty({ description: '请求方式' })
  requestMethod!: string

  @ApiProperty({ description: '操作人' })
  operName!: string

  @ApiProperty({ description: '请求地址' })
  operUrl!: string

  @ApiProperty({ description: '请求IP' })
  operIp!: string

  @ApiProperty({ description: '请求地点' })
  location!: string

  @ApiProperty({ description: '请求参数', type: String, nullable: true })
  operParam!: string | null

  @ApiProperty({ description: '请求状态', type: Number })
  status!: number

  @ApiProperty({ description: '错误信息', type: String, nullable: true })
  errorMsg!: string | null

  @ApiProperty({ description: '操作时间' })
  operateTime!: Date

  @ApiProperty({ description: '耗时', type: Number })
  costTime!: number
}
