/**
 * 角色菜单授权接口的 DTO：分配菜单与查询已分配菜单。
 */
import { ApiProperty } from '@nestjs/swagger'
import { ArrayNotEmpty, IsArray, IsUUID } from 'class-validator'

/**
 * 为角色分配菜单请求：以 menuIds 全量覆盖该角色已有授权
 */
export class AssignMenuForRoleReqDto {
  @ApiProperty({ description: '角色ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string

  @ApiProperty({
    description: '菜单ID数组',
    type: 'array',
    items: { type: 'string' },
  })
  @IsArray()
  @ArrayNotEmpty({ message: 'ID数组不能为空' })
  @IsUUID('7', { each: true, message: 'ID格式不正确' })
  menuIds!: string[]
}

/**
 * 查询角色已分配菜单请求
 */
export class FindAssignedMenuForRoleReqDto {
  @ApiProperty({ description: '角色ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}
