import type { SysDictDataEntity } from '~db/entities/sys-dict-data.entity'
import type { IYesOrNoEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { YesOrNoEnumMap } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 系统字典数据
 */
export class SysDictDataEntityDto extends BaseEntityDto implements EntityDtoInstance<SysDictDataEntity> {
  @ApiProperty({ description: '字典标签' })
  dictLabel!: string

  @ApiProperty({ description: '字典值' })
  dictValue!: string

  @ApiProperty({ description: '字典类型' })
  dictType!: string

  @ApiProperty({ description: '是否可用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}
