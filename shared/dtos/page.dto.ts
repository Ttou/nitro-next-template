import { ApiProperty } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsInt, Min } from 'class-validator'

/**
 * 分页请求传输对象
 */
export class PageReqDto {
  @ApiProperty({ description: '页码', default: 1 })
  @Type(() => Number)
  @IsInt({ message: '页码必须是正整数' })
  @Min(1, { message: '页码必须是正整数' })
  page!: number

  @ApiProperty({ description: '页长', default: 20 })
  @Type(() => Number)
  @IsInt({ message: '页长必须是正整数' })
  @Min(1, { message: '页长必须是正整数' })
  pageSize!: number
}

/**
 * 分页响应传输对象
 */
export class PageResDto<T = unknown> {
  @ApiProperty({ description: '页码' })
  page!: number

  @ApiProperty({ description: '页长' })
  pageSize!: number

  @ApiProperty({ description: '总数' })
  total!: number

  data!: T[]
}
