/**
 * 在线用户接口的 DTO：分页查询请求、分页项与分页响应。
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional, IsString } from 'class-validator'
import { SysUserEntityNoPasswordDto } from '~shared/dtos/for-db'
import { PageReqDto, PageResDto } from '../page.dto'

/**
 * 分页查询在线用户请求
 */
export class FindMonitorOnlinePageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '用户名' })
  @IsOptional()
  @IsString()
  userName?: string

  @ApiPropertyOptional({ description: '昵称' })
  @IsOptional()
  @IsString()
  nickName?: string
}

/**
 * 在线用户分页项响应传输对象
 */
export class FindMonitorOnlinePageItemResDto extends SysUserEntityNoPasswordDto {}

export class FindMonitorOnlinePageResDto extends PageResDto<FindMonitorOnlinePageItemResDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [FindMonitorOnlinePageItemResDto],
  })
  override data: FindMonitorOnlinePageItemResDto[] = []
}
