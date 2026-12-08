/**
 * 系统通知公告接口的请求 / 响应 DTO：分页查询、新增与修改。
 */
import type { INoticeStatusEnum, INoticeTypeEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator'
import { SysNoticeEntityDto } from '~shared/dtos/for-db'
import { NoticeStatusEnumValues, NoticeTypeEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'

/**
 * 通知公告分页查询请求，按标题 / 类型 / 状态与时间范围过滤
 */
export class FindSystemNoticePageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '公告标题' })
  @IsOptional()
  @IsString()
  noticeTitle?: string

  @ApiPropertyOptional({ description: '公告类型' })
  @IsOptional()
  @IsEnumValues(NoticeTypeEnumValues, { message: '公告类型枚举值不正确' })
  noticeType?: INoticeTypeEnum

  @ApiPropertyOptional({ description: '状态' })
  @IsOptional()
  @IsEnumValues(NoticeStatusEnumValues, { message: '状态枚举值不正确' })
  status?: INoticeStatusEnum

  @ApiPropertyOptional({ description: '开始时间' })
  @IsOptional()
  @IsDateString({}, { message: '开始时间格式不正确' })
  beginTime?: string

  @ApiPropertyOptional({ description: '结束时间' })
  @IsOptional()
  @IsDateString({}, { message: '结束时间格式不正确' })
  endTime?: string
}

export class FindSystemNoticePageResDto extends PageResDto<SysNoticeEntityDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysNoticeEntityDto],
  })
  override data: SysNoticeEntityDto[] = []
}

/**
 * 新增通知公告请求
 */
export class CreateSystemNoticeReqDto {
  @ApiProperty({ description: '公告标题' })
  @IsString()
  @IsNotEmpty({ message: '公告标题不能为空' })
  noticeTitle!: string

  @ApiProperty({ description: '公告类型' })
  @IsEnumValues(NoticeTypeEnumValues, { message: '公告类型枚举值不正确' })
  noticeType!: INoticeTypeEnum

  @ApiProperty({ description: '公告内容' })
  @IsString()
  @IsNotEmpty({ message: '公告内容不能为空' })
  noticeContent!: string

  @ApiPropertyOptional({ description: '状态' })
  @IsOptional()
  @IsEnumValues(NoticeStatusEnumValues, { message: '状态枚举值不正确' })
  status?: INoticeStatusEnum

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  remark?: string
}

/**
 * 修改通知公告请求，在新增字段基础上补充主键
 */
export class UpdateSystemNoticeReqDto extends CreateSystemNoticeReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}
