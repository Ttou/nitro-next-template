import type { SysMailLogEntity } from '~db/entities/sys-mail-log.entity'
import type { IMailStatusEnum, IMailTypeEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { BaseEntityDto } from './base.dto'

/**
 * 邮件发送日志
 */
export class SysMailLogEntityDto extends BaseEntityDto implements EntityDtoInstance<SysMailLogEntity> {
  @ApiProperty({ description: '邮件类型' })
  mailType!: IMailTypeEnum

  @ApiProperty({ description: '收件人' })
  toAddress!: string

  @ApiProperty({ description: '抄送人', type: String, nullable: true })
  ccAddress!: string | null

  @ApiProperty({ description: '密送人', type: String, nullable: true })
  bccAddress!: string | null

  @ApiProperty({ description: '邮件主题', type: String, nullable: true })
  subject!: string | null

  @ApiProperty({ description: '模板名' })
  template!: string

  @ApiProperty({ description: '发送状态' })
  status!: IMailStatusEnum

  @ApiProperty({ description: '尝试次数', type: Number })
  attempts!: number

  @ApiProperty({ description: 'Message-ID', type: String, nullable: true })
  messageId!: string | null

  @ApiProperty({ description: '服务商消息 ID', type: String, nullable: true })
  providerMessageId!: string | null

  @ApiProperty({ description: '失败原因', type: String, nullable: true })
  errorMsg!: string | null

  @ApiProperty({ description: '业务类型', type: String, nullable: true })
  bizType!: string | null

  @ApiProperty({ description: '业务主键', type: String, nullable: true })
  bizId!: string | null

  @ApiProperty({ description: '发送时间', type: Date, nullable: true })
  sentAt!: Date | null
}
