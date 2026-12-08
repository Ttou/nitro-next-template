import type { SysDictTypeEntity } from '~db/entities/sys-dict-type.entity'
import type { IYesOrNoEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { YesOrNoEnumMap } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 系统字典类型
 */
export class SysDictTypeEntityDto extends BaseEntityDto implements EntityDtoInstance<SysDictTypeEntity> {
  @ApiProperty({ description: '字典名称' })
  dictName!: string

  @ApiProperty({ description: '字典类型' })
  dictType!: string

  @ApiProperty({ description: '是否可用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}
