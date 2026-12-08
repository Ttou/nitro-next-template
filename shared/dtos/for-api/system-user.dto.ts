/**
 * 系统用户接口的 DTO：分页查询、增删改、重置密码、状态切换与导入结果。
 */
import type { IYesOrNoEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsArray, IsEmail, IsNotEmpty, IsOptional, IsPhoneNumber, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator'
import { SysDeptEntityExcludeRelationDto, SysPostEntityExcludeRelationDto, SysRoleEntityExcludeRelationDto, SysUserEntityNoPasswordDto } from '~shared/dtos/for-db'
import { YesOrNoEnumMap, YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues, IsPasswordStrength } from '../validators'
import { ImportResultDto } from './import-result.dto'

export class FindSystemUserPageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '用户名' })
  @IsOptional()
  @IsString()
  userName?: string

  @ApiPropertyOptional({ description: '昵称' })
  @IsOptional()
  @IsString()
  nickName?: string

  @ApiPropertyOptional({ description: '手机号码' })
  @IsOptional()
  @IsPhoneNumber('CN', { message: '手机号码格式不正确' })
  phone?: string

  @ApiPropertyOptional({ description: '邮箱' })
  @IsOptional()
  @IsEmail({}, { message: '邮箱格式不正确' })
  email?: string

  @ApiPropertyOptional({ description: '性别' })
  @IsOptional()
  @IsString()
  sex?: string

  @ApiPropertyOptional({ description: '是否可用', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '可用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum

  @ApiPropertyOptional({ description: '部门ID' })
  @IsOptional()
  @IsUUID('7', { message: '部门ID格式不正确' })
  deptId?: string
}

/**
 * 系统用户（含角色 / 部门 / 岗位，不含密码）
 */
export class SysUserEntityWithRelationsNoPasswordDto extends SysUserEntityNoPasswordDto {
  @ApiProperty({
    description: '角色列表',
    type: () => [SysRoleEntityExcludeRelationDto],
  })
  roles!: SysRoleEntityExcludeRelationDto[]

  @ApiProperty({
    description: '部门列表',
    type: () => [SysDeptEntityExcludeRelationDto],
  })
  depts!: SysDeptEntityExcludeRelationDto[]

  @ApiProperty({
    description: '岗位列表',
    type: () => [SysPostEntityExcludeRelationDto],
  })
  posts!: SysPostEntityExcludeRelationDto[]
}

export class FindSystemUserPageResDto extends PageResDto<SysUserEntityWithRelationsNoPasswordDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysUserEntityWithRelationsNoPasswordDto],
  })
  override data: SysUserEntityWithRelationsNoPasswordDto[] = []
}

/**
 * 用户新增 / 编辑的公共字段
 *
 * 编辑不包含密码：创建时才做 bcrypt 加密，编辑表单也隐藏了密码字段。
 */
class SystemUserReqBaseDto {
  @ApiProperty({ description: '用户名' })
  @IsString()
  @IsNotEmpty({ message: '用户名不能为空' })
  userName!: string

  @ApiProperty({ description: '昵称' })
  @IsString()
  @IsNotEmpty({ message: '昵称不能为空' })
  nickName!: string

  @ApiPropertyOptional({ description: '性别' })
  @IsOptional()
  @IsString()
  sex?: string

  @ApiPropertyOptional({ description: '手机号码' })
  @IsOptional()
  @IsPhoneNumber('CN', { message: '手机号码格式不正确' })
  phone?: string

  @ApiPropertyOptional({ description: '邮箱' })
  @IsOptional()
  @IsEmail({}, { message: '邮箱格式不正确' })
  email?: string

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  remark?: string

  @ApiPropertyOptional({ description: '是否可用', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '可用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum

  @ApiPropertyOptional({
    description: '角色ID列表',
    type: 'array',
    items: { type: 'string' },
    default: [],
  })
  @IsArray()
  @IsUUID('7', { each: true, message: '角色ID格式不正确' })
  roleIds: string[] = []

  @ApiPropertyOptional({
    description: '部门ID列表',
    type: 'array',
    items: { type: 'string' },
    default: [],
  })
  @IsArray()
  @IsUUID('7', { each: true, message: '部门ID格式不正确' })
  deptIds: string[] = []

  @ApiPropertyOptional({
    description: '岗位ID列表',
    type: 'array',
    items: { type: 'string' },
    default: [],
  })
  @IsArray()
  @IsUUID('7', { each: true, message: '岗位ID格式不正确' })
  postIds: string[] = []
}

export class CreateSystemUserReqDto extends SystemUserReqBaseDto {
  @ApiProperty({ description: '密码' })
  @IsNotEmpty({ message: '密码不能为空' })
  @MinLength(8, { message: '密码长度不能少于8位' })
  @MaxLength(32, { message: '密码长度不能超过32位' })
  @Matches(/^\S*$/, { message: '密码不能包含空白字符' })
  @IsPasswordStrength({ message: '密码需包含大写字母、小写字母、数字、特殊字符中的至少三类' })
  password!: string
}

/**
 * 编辑用户请求体
 *
 * 编辑不修改密码：创建时才做 bcrypt 加密，编辑表单也隐藏了密码字段，
 * 若沿用 create schema，未加密的值会被 service 直接 assign 到实体
 */
export class UpdateSystemUserReqDto extends SystemUserReqBaseDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}

/**
 * 重置用户密码请求体
 *
 * 由管理员发起，不需要旧密码；服务端重新 bcrypt 后写入
 */
export class ResetSystemUserPasswordReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string

  @ApiProperty({ description: '新密码' })
  @IsNotEmpty({ message: '密码不能为空' })
  @MinLength(8, { message: '密码长度不能少于8位' })
  @MaxLength(32, { message: '密码长度不能超过32位' })
  @Matches(/^\S*$/, { message: '密码不能包含空白字符' })
  @IsPasswordStrength({ message: '密码需包含大写字母、小写字母、数字、特殊字符中的至少三类' })
  password!: string
}

/**
 * 启用/禁用用户请求体
 */
export class UpdateSystemUserAvailableReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string

  @ApiProperty({ description: '是否可用', enum: YesOrNoEnumMap })
  @IsEnumValues(YesOrNoEnumValues, { message: '可用状态枚举值不正确' })
  isAvailable!: IYesOrNoEnum
}

/**
 * 导入系统用户响应传输对象
 */
export class ImportSystemUserResDto extends ImportResultDto {}
