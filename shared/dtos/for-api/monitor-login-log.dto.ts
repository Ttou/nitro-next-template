/**
 * 登录日志接口的 DTO：分页查询请求与响应。
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsOptional, IsString } from 'class-validator'
import { SysLoginLogEntityDto } from '~shared/dtos/for-db'
import { PageReqDto, PageResDto } from '../page.dto'

/**
 * 分页查询登录日志请求
 */
export class FindMonitorLoginLogPageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '用户名' })
  @IsOptional()
  @IsString()
  userName?: string

  @ApiPropertyOptional({ description: '昵称' })
  @IsOptional()
  @IsString()
  nickName?: string

  @ApiPropertyOptional({ description: '开始时间' })
  @IsOptional()
  @IsDateString({}, { message: '开始时间格式不正确' })
  beginTime?: string

  @ApiPropertyOptional({ description: '结束时间' })
  @IsOptional()
  @IsDateString({}, { message: '结束时间格式不正确' })
  endTime?: string
}

export class FindMonitorLoginLogPageResDto extends PageResDto<SysLoginLogEntityDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysLoginLogEntityDto],
  })
  override data: SysLoginLogEntityDto[] = []
}
