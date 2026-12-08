/**
 * 岗位授权用户的 DTO：已分配 / 未分配用户分页，以及批量分配与取消分配。
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { ArrayNotEmpty, IsArray, IsOptional, IsString, IsUUID } from 'class-validator'
import { SysPostEntityExcludeRelationDto, SysUserEntityNoPasswordDto } from '~shared/dtos/for-db'
import { PageReqDto, PageResDto } from '../page.dto'

export class FindAllocatedUserPageForPostReqDto extends PageReqDto {
  @ApiProperty({ description: '岗位ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string

  @ApiPropertyOptional({ description: '用户名' })
  @IsOptional()
  @IsString()
  userName?: string

  @ApiPropertyOptional({ description: '昵称' })
  @IsOptional()
  @IsString()
  nickName?: string
}

export class FindUnallocatedUserPageForPostReqDto extends FindAllocatedUserPageForPostReqDto {}

export class AllocateUserForPostReqDto {
  @ApiProperty({ description: '岗位ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string

  @ApiProperty({
    description: '用户ID数组',
    type: 'array',
    items: { type: 'string' },
  })
  @IsArray()
  @ArrayNotEmpty({ message: 'ID数组不能为空' })
  @IsUUID('7', { each: true, message: 'ID格式不正确' })
  ids!: string[]
}

export class UnallocateUserForPostReqDto extends AllocateUserForPostReqDto {}

/**
 * 带岗位的用户分页项
 */
export class SysUserEntityWithPostsDto extends SysUserEntityNoPasswordDto {
  @ApiProperty({
    description: '岗位列表',
    type: () => [SysPostEntityExcludeRelationDto],
  })
  posts!: SysPostEntityExcludeRelationDto[]
}

export class FindAllocatedUserPageForPostResDto extends PageResDto<SysUserEntityWithPostsDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysUserEntityWithPostsDto],
  })
  override data: SysUserEntityWithPostsDto[] = []
}

export class FindUnallocatedUserPageForPostResDto extends FindAllocatedUserPageForPostResDto {}
