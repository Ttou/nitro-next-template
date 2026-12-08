/**
 * 缓存监控接口的 DTO：缓存分页、按键查询与批量删除。
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { ArrayNotEmpty, IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator'
import { PageReqDto, PageResDto } from '../page.dto'

export class FindMonitorCachePageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '缓存键' })
  @IsOptional()
  @IsString()
  key?: string
}

/**
 * 缓存分页项响应传输对象
 */
export class FindMonitorCachePageItemResDto {
  @ApiProperty({ description: '缓存键' })
  key!: string

  @ApiProperty({ description: '缓存过期时间', type: Number })
  ttl!: number
}

export class FindMonitorCachePageResDto extends PageResDto<FindMonitorCachePageItemResDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [FindMonitorCachePageItemResDto],
  })
  override data: FindMonitorCachePageItemResDto[] = []
}

export class FindMonitorCacheByKeyReqDto {
  @ApiProperty({ description: '缓存键名' })
  @IsString()
  @IsNotEmpty({ message: '缓存键名不能为空' })
  cacheKey!: string
}

export class RemoveMonitorCacheReqDto {
  @ApiProperty({
    description: '缓存键数组',
    type: 'array',
    items: { type: 'string' },
  })
  @IsArray()
  @ArrayNotEmpty({ message: '缓存键数组不能为空' })
  @IsString({ each: true, message: '缓存键必须是字符串' })
  keys!: string[]
}
