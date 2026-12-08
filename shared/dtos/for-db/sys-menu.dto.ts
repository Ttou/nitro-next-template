import type { SysMenuEntity } from '~db/entities/sys-menu.entity'
import type { IMenuTypeEnum, IYesOrNoEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { MenuTypeEnumMap, YesOrNoEnumMap } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 系统菜单（不含关联）
 */
export class SysMenuEntityExcludeRelationDto extends BaseEntityDto implements EntityDtoInstance<SysMenuEntity> {
  @ApiProperty({ description: '父菜单ID', type: String, nullable: true })
  parentId!: string | null

  @ApiProperty({ description: '菜单名称' })
  menuName!: string

  @ApiProperty({ description: '菜单键值' })
  menuKey!: string

  @ApiProperty({ description: '菜单类型', enum: MenuTypeEnumMap })
  menuType!: IMenuTypeEnum

  @ApiProperty({ description: '排序', type: Number })
  orderNum!: number

  @ApiProperty({ description: '路径', type: String, nullable: true })
  path!: string | null

  @ApiProperty({ description: '组件', type: String, nullable: true })
  component!: string | null

  @ApiProperty({ description: '重定向', type: String, nullable: true })
  redirect!: string | null

  @ApiProperty({ description: '图标', type: String, nullable: true })
  icon!: string | null

  @ApiProperty({ description: '是否可用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum

  @ApiProperty({
    description: '是否缓存',
    type: String,
    nullable: true,
    enum: YesOrNoEnumMap,
  })
  isCache!: IYesOrNoEnum | null

  @ApiProperty({
    description: '是否内嵌',
    type: String,
    nullable: true,
    enum: YesOrNoEnumMap,
  })
  isFrame!: IYesOrNoEnum | null

  @ApiProperty({
    description: '是否显示',
    type: String,
    nullable: true,
    enum: YesOrNoEnumMap,
  })
  isVisible!: IYesOrNoEnum | null

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}
