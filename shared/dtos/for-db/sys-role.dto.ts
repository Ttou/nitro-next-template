import type { SysRoleEntity } from '~db/entities/sys-role.entity'
import type { IDataScopeEnum, IYesOrNoEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { DataScopeEnumValues, YesOrNoEnumMap } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 系统角色（不含关联）
 */
export class SysRoleEntityExcludeRelationDto extends BaseEntityDto implements EntityDtoInstance<SysRoleEntity> {
  @ApiProperty({ description: '角色键值' })
  roleKey!: string

  @ApiProperty({ description: '角色名称' })
  roleName!: string

  @ApiProperty({ description: '数据范围', enum: DataScopeEnumValues })
  dataScope!: IDataScopeEnum

  @ApiProperty({ description: '是否可用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}
