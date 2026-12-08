import type { SysPostEntity } from '~db/entities/sys-post.entity'
import type { IYesOrNoEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { BaseEntityDto } from './base.dto'

/**
 * 系统岗位（不含关联）
 */
export class SysPostEntityExcludeRelationDto extends BaseEntityDto implements EntityDtoInstance<SysPostEntity> {
  @ApiProperty({ description: '岗位键值' })
  postKey!: string

  @ApiProperty({ description: '岗位名称' })
  postName!: string

  @ApiProperty({ description: '是否可用' })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '是否删除' })
  isDelete!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}
