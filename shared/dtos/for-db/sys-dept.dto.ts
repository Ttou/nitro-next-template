import type { SysDeptEntity } from '~db/entities/sys-dept.entity'
import type { IYesOrNoEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { YesOrNoEnumMap } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 系统部门（不含关联）
 */
export class SysDeptEntityExcludeRelationDto extends BaseEntityDto implements EntityDtoInstance<SysDeptEntity> {
  @ApiProperty({ description: '父部门ID', type: String, nullable: true })
  parentId!: string | null

  @ApiProperty({ description: '部门键值' })
  deptKey!: string

  @ApiProperty({ description: '部门名称' })
  deptName!: string

  @ApiProperty({ description: '部门负责人用户 ID', type: String, nullable: true })
  leaderUserId!: string | null

  @ApiProperty({ description: '是否可用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}
