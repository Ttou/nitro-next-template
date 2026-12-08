/**
 * 角色授权用户的 DTO：已分配 / 未分配用户分页，以及批量分配与取消分配。
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { ArrayNotEmpty, IsArray, IsOptional, IsString, IsUUID } from 'class-validator'
import { SysRoleEntityExcludeRelationDto, SysUserEntityNoPasswordDto } from '~shared/dtos/for-db'
import { PageReqDto, PageResDto } from '../page.dto'

export class FindAllocatedUserPageForRoleReqDto extends PageReqDto {
  @ApiProperty({ description: '角色ID' })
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

export class FindUnallocatedUserPageForRoleReqDto extends FindAllocatedUserPageForRoleReqDto {}

export class AllocateUserForRoleReqDto {
  @ApiProperty({ description: '角色ID' })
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

export class UnallocateUserForRoleReqDto extends AllocateUserForRoleReqDto {}

/**
 * 带角色的用户分页项
 */
export class SysUserEntityWithRolesDto extends SysUserEntityNoPasswordDto {
  @ApiProperty({
    description: '角色列表',
    type: () => [SysRoleEntityExcludeRelationDto],
  })
  roles!: SysRoleEntityExcludeRelationDto[]
}

export class FindAllocatedUserPageForRoleResDto extends PageResDto<SysUserEntityWithRolesDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysUserEntityWithRolesDto],
  })
  override data: SysUserEntityWithRolesDto[] = []
}

export class FindUnallocatedUserPageForRoleResDto extends FindAllocatedUserPageForRoleResDto {}
