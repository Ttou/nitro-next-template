/**
 * 当前用户接口的 DTO：个人信息、密码、角色菜单、通知公告与收件箱。
 */
import type { INoticeTypeEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { ArrayNotEmpty, IsArray, IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsPhoneNumber, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator'
import { SysDeptEntityExcludeRelationDto, SysMenuEntityExcludeRelationDto, SysNoticeEntityDto, SysRoleEntityExcludeRelationDto, SysUserEntityNoPasswordDto } from '~shared/dtos/for-db'
import { NoticeTypeEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues, IsEqual, IsPasswordStrength } from '../validators'

/**
 * 更新当前用户密码请求体
 */
export class UpdateCurrentUserPasswordReqDto {
  @ApiProperty({ description: '旧密码' })
  @IsString()
  @IsNotEmpty({ message: '旧密码不能为空' })
  oldPassword!: string

  @ApiProperty({ description: '新密码' })
  @IsNotEmpty({ message: '新密码不能为空' })
  @MinLength(8, { message: '密码长度不能少于8位' })
  @MaxLength(32, { message: '密码长度不能超过32位' })
  @Matches(/^\S*$/, { message: '密码不能包含空白字符' })
  @IsPasswordStrength({ message: '密码需包含大写字母、小写字母、数字、特殊字符中的至少三类' })
  newPassword!: string

  @ApiProperty({ description: '确认密码' })
  @IsEqual('newPassword', { message: '两次密码不一致' })
  confirmPassword!: string
}

/**
 * 更新当前用户个人信息请求体
 */
export class UpdateCurrentUserProfileReqDto {
  @ApiPropertyOptional({ description: '昵称' })
  @IsOptional()
  @IsString()
  nickName?: string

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

  @ApiPropertyOptional({ description: '头像' })
  @IsOptional()
  @IsString()
  avatar?: string
}

/**
 * 校验当前用户密码请求体（锁屏解锁）
 */
export class VerifyCurrentUserPasswordReqDto {
  @ApiProperty({ description: '密码' })
  @IsString()
  @IsNotEmpty({ message: '密码不能为空' })
  password!: string
}

/**
 * 当前用户的角色（含菜单）
 */
class SysRoleEntityWithMenusRelationDto extends SysRoleEntityExcludeRelationDto {
  @ApiProperty({
    description: '菜单列表',
    type: () => [SysMenuEntityExcludeRelationDto],
  })
  menus!: SysMenuEntityExcludeRelationDto[]
}

/**
 * 当前用户信息响应传输对象
 */
export class CurrentUserGetInfoResDto extends SysUserEntityNoPasswordDto {
  @ApiProperty({
    description: '角色列表',
    type: () => [SysRoleEntityWithMenusRelationDto],
  })
  roles!: SysRoleEntityWithMenusRelationDto[]

  @ApiProperty({
    description: '部门列表',
    type: () => [SysDeptEntityExcludeRelationDto],
  })
  depts!: SysDeptEntityExcludeRelationDto[]

  @ApiProperty({ description: '密码是否已过期，需先修改密码' })
  passwordExpired!: boolean
}

/**
 * 当前用户个人信息响应传输对象
 */
export class CurrentUserGetProfileResDto extends SysUserEntityNoPasswordDto {}

/**
 * 当前用户可见的公告（含已读状态）
 */
export class CurrentUserNoticeItemDto extends SysNoticeEntityDto {
  @ApiProperty({ description: '当前用户是否已读' })
  isRead!: boolean
}

/**
 * 头部通知角标响应传输对象
 */
export class CurrentUserFindNoticesResDto {
  @ApiProperty({ description: '公告总数', type: Number })
  total!: number

  @ApiProperty({ description: '未读公告数', type: Number })
  unreadTotal!: number

  @ApiProperty({
    description: '公告列表',
    type: () => [CurrentUserNoticeItemDto],
  })
  data!: CurrentUserNoticeItemDto[]
}

/**
 * 收件箱分页请求
 */
export class FindCurrentUserNoticePageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '公告标题' })
  @IsOptional()
  @IsString()
  noticeTitle?: string

  @ApiPropertyOptional({ description: '公告类型' })
  @IsOptional()
  @IsEnumValues(NoticeTypeEnumValues, { message: '公告类型枚举值不正确' })
  noticeType?: INoticeTypeEnum

  @ApiPropertyOptional({ description: '是否已读' })
  @IsOptional()
  @IsBoolean()
  isRead?: boolean
}

/**
 * 收件箱分页响应
 */
export class FindCurrentUserNoticePageResDto extends PageResDto<CurrentUserNoticeItemDto> {
  @ApiProperty({ description: '未读公告数', type: Number })
  unreadTotal!: number

  @ApiProperty({
    description: '公告列表',
    type: () => [CurrentUserNoticeItemDto],
  })
  override data: CurrentUserNoticeItemDto[] = []
}

/**
 * 标记通知已读请求
 */
export class ReadCurrentUserNoticesReqDto {
  @ApiPropertyOptional({
    description: '通知ID列表',
    type: 'array',
    items: { type: 'string' },
    default: [],
  })
  @ValidateIf(value => !value.all)
  @IsArray()
  @ArrayNotEmpty({ message: '请选择要标记的通知' })
  @IsUUID('7', { each: true, message: '通知ID格式不正确' })
  ids: string[] = []

  @ApiPropertyOptional({ description: '是否标记全部已读', default: false })
  @IsOptional()
  @IsBoolean()
  all: boolean = false
}

/**
 * 标记通知已读响应
 */
export class ReadCurrentUserNoticesResDto {
  @ApiProperty({ description: '未读公告数', type: Number })
  unreadTotal!: number
}
