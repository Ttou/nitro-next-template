/**
 * 系统菜单接口的请求 DTO：列表查询、新增与修改。
 *
 * 菜单按树形维护，parentId 为空表示顶级菜单。
 */
import type { IMenuTypeEnum, IYesOrNoEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsDefined, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator'
import { MenuTypeEnumMap, MenuTypeEnumValues, YesOrNoEnumMap, YesOrNoEnumValues } from '~shared/enums'
import { IsEnumValues } from '../validators'

/**
 * 菜单列表查询请求，不分页，按名称 / 标识 / 可用状态过滤
 */
export class FindSystemMenuListReqDto {
  @ApiPropertyOptional({ description: '菜单名称' })
  @IsOptional()
  @IsString()
  menuName?: string

  @ApiPropertyOptional({ description: '菜单标识' })
  @IsOptional()
  @IsString()
  menuKey?: string

  @ApiPropertyOptional({ description: '是否可用', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '可用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum
}

/**
 * 新增菜单请求，parentId 为空表示顶级菜单
 */
export class CreateSystemMenuReqDto {
  @ApiPropertyOptional({ description: '父菜单ID' })
  @IsOptional()
  @IsUUID('7', { message: '父菜单ID格式不正确' })
  parentId?: string

  @ApiProperty({ description: '菜单标识' })
  @IsString()
  @IsNotEmpty({ message: '菜单标识不能为空' })
  menuKey!: string

  @ApiProperty({ description: '菜单名称' })
  @IsString()
  @IsNotEmpty({ message: '菜单名称不能为空' })
  menuName!: string

  @ApiProperty({ description: '菜单类型', enum: MenuTypeEnumMap })
  @IsNotEmpty({ message: '菜单类型不能为空' })
  @IsEnumValues(MenuTypeEnumValues, { message: '菜单类型枚举值不正确' })
  menuType!: IMenuTypeEnum

  @ApiProperty({ description: '菜单排序', type: Number })
  @Type(() => Number)
  @IsDefined({ message: '菜单排序不能为空' })
  @IsInt({ message: '菜单排序必须是整数' })
  orderNum!: number

  @ApiPropertyOptional({ description: '路由地址' })
  @IsOptional()
  @IsString()
  path?: string

  @ApiPropertyOptional({ description: '组件' })
  @IsOptional()
  @IsString()
  component?: string

  @ApiPropertyOptional({ description: '重定向' })
  @IsOptional()
  @IsString()
  redirect?: string

  @ApiPropertyOptional({ description: '图标' })
  @IsOptional()
  @IsString()
  icon?: string

  @ApiPropertyOptional({ description: '是否可用', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '是否可用枚举值不正确' })
  isAvailable?: IYesOrNoEnum

  @ApiPropertyOptional({ description: '是否外链', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '是否外链枚举值不正确' })
  isFrame?: IYesOrNoEnum

  @ApiPropertyOptional({ description: '是否缓存', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '是否缓存枚举值不正确' })
  isCache?: IYesOrNoEnum

  @ApiPropertyOptional({ description: '是否显示', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '是否显示枚举值不正确' })
  isVisible?: IYesOrNoEnum

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  remark?: string
}

/**
 * 修改菜单请求，在新增字段基础上补充主键
 */
export class UpdateSystemMenuReqDto extends CreateSystemMenuReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}
