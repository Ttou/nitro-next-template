import type { SysUserEntity } from '~db/entities/sys-user.entity'
import type { IYesOrNoEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { YesOrNoEnumMap } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 系统用户（不含关联）
 */
export class SysUserEntityExcludeRelationDto extends BaseEntityDto implements EntityDtoInstance<SysUserEntity> {
  @ApiProperty({ description: '账号' })
  userName!: string

  @ApiProperty({ description: '昵称' })
  nickName!: string

  @ApiProperty({ description: '密码' })
  password!: string

  @ApiProperty({ description: '密码更新时间', type: Date, nullable: true })
  passwordUpdatedAt!: Date | null

  @ApiProperty({ description: '邮箱', type: String, nullable: true })
  email!: string | null

  @ApiProperty({ description: '手机号码', type: String, nullable: true })
  phone!: string | null

  @ApiProperty({ description: '性别', type: String, nullable: true })
  sex!: string | null

  @ApiProperty({ description: '头像', type: String, nullable: true })
  avatar!: string | null

  @ApiProperty({ description: '是否可用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '邮箱是否已验证', enum: YesOrNoEnumMap })
  isEmailVerified!: IYesOrNoEnum

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}

/**
 * 系统用户（不含关联、不含密码）
 */
export class SysUserEntityNoPasswordDto extends BaseEntityDto {
  @ApiProperty({ description: '账号' })
  userName!: string

  @ApiProperty({ description: '昵称' })
  nickName!: string

  @ApiProperty({ description: '密码更新时间', type: Date, nullable: true })
  passwordUpdatedAt!: Date | null

  @ApiProperty({ description: '邮箱', type: String, nullable: true })
  email!: string | null

  @ApiProperty({ description: '手机号码', type: String, nullable: true })
  phone!: string | null

  @ApiProperty({ description: '性别', type: String, nullable: true })
  sex!: string | null

  @ApiProperty({ description: '头像', type: String, nullable: true })
  avatar!: string | null

  @ApiProperty({ description: '是否可用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '邮箱是否已验证', enum: YesOrNoEnumMap })
  isEmailVerified!: IYesOrNoEnum

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}

/**
 * 系统用户分页项
 */
export class SysUserEntityNoRelationsNoPasswordDto extends BaseEntityDto {
  @ApiProperty({ description: '账号' })
  userName!: string

  @ApiProperty({ description: '昵称' })
  nickName!: string

  @ApiProperty({ description: '密码更新时间', type: Date, nullable: true })
  passwordUpdatedAt!: Date | null

  @ApiProperty({ description: '邮箱', type: String, nullable: true })
  email!: string | null

  @ApiProperty({ description: '手机号码', type: String, nullable: true })
  phone!: string | null

  @ApiProperty({ description: '性别', type: String, nullable: true })
  sex!: string | null

  @ApiProperty({ description: '头像', type: String, nullable: true })
  avatar!: string | null

  @ApiProperty({ description: '是否可用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '邮箱是否已验证', enum: YesOrNoEnumMap })
  isEmailVerified!: IYesOrNoEnum

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}
