import type { SysConfigEntity } from '~db/entities/sys-config.entity'
import type { IYesOrNoEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { YesOrNoEnumMap } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 系统配置
 */
export class SysConfigEntityDto extends BaseEntityDto implements EntityDtoInstance<SysConfigEntity> {
  @ApiProperty({ description: '配置键值' })
  configKey!: string

  @ApiProperty({ description: '配置名称' })
  configName!: string

  @ApiProperty({ description: '配置值' })
  configValue!: string

  @ApiProperty({ description: '是否内置', enum: YesOrNoEnumMap })
  isBuiltin!: IYesOrNoEnum

  @ApiProperty({ description: '是否可用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}
