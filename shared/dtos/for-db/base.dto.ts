import type { BaseEntity } from '~db/entities/base.entity'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'

/**
 * 实体公共字段
 */
export class BaseEntityDto implements EntityDtoInstance<BaseEntity> {
  @ApiProperty({ description: '主键' })
  id!: string

  @ApiProperty({ description: '创建人', type: String, nullable: true })
  createBy!: string | null

  @ApiProperty({ description: '创建时间' })
  createdAt!: Date

  @ApiProperty({ description: '更新人', type: String, nullable: true })
  updateBy!: string | null

  @ApiProperty({ description: '更新时间' })
  updatedAt!: Date
}
