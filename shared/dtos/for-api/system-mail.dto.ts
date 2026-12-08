/**
 * 邮件日志接口的 DTO：分页查询与测试邮件发送。
 */
import type { IMailStatusEnum, IMailTypeEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsEmail, IsOptional, IsString } from 'class-validator'
import { SysMailLogEntityDto } from '~shared/dtos/for-db'
import { MailStatusEnumValues, MailTypeEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'

/**
 * 分页查询邮件日志请求
 */
export class FindSystemMailLogPageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '收件人' })
  @IsOptional()
  @IsString()
  toAddress?: string

  @ApiPropertyOptional({ description: '邮件类型' })
  @IsOptional()
  @IsEnumValues(MailTypeEnumValues, { message: '邮件类型枚举值不正确' })
  mailType?: IMailTypeEnum

  @ApiPropertyOptional({ description: '发送状态' })
  @IsOptional()
  @IsEnumValues(MailStatusEnumValues, { message: '发送状态枚举值不正确' })
  status?: IMailStatusEnum

  @ApiPropertyOptional({ description: '开始时间' })
  @IsOptional()
  @IsDateString({}, { message: '开始时间格式不正确' })
  beginTime?: string

  @ApiPropertyOptional({ description: '结束时间' })
  @IsOptional()
  @IsDateString({}, { message: '结束时间格式不正确' })
  endTime?: string
}

export class FindSystemMailLogPageResDto extends PageResDto<SysMailLogEntityDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysMailLogEntityDto],
  })
  override data: SysMailLogEntityDto[] = []
}

/**
 * 发送测试邮件请求
 */
export class SendTestMailReqDto {
  @ApiProperty({ description: '收件邮箱' })
  @IsEmail({}, { message: '收件邮箱格式不正确' })
  to!: string
}

/**
 * 发送测试邮件响应
 */
export class SendTestMailResDto {
  @ApiProperty({ description: 'Message-ID' })
  messageId!: string

  @ApiPropertyOptional({ description: '服务商消息 ID' })
  providerMessageId?: string

  @ApiProperty({
    description: '已接受的收件人',
    type: [String],
  })
  accepted!: string[]

  @ApiProperty({ description: '尝试次数', type: Number })
  attempts!: number
}
