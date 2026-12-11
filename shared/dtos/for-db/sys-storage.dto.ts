import type { SysStorageFileEntity } from '~db/entities/sys-storage-file.entity'
import type { IStorageBizEnum, IStorageVisibilityEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { StorageBizEnumValues, StorageVisibilityEnumValues } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 存储文件
 */
export class SysStorageFileEntityDto extends BaseEntityDto implements EntityDtoInstance<SysStorageFileEntity> {
  @ApiProperty({ description: '存储路径' })
  key!: string

  @ApiProperty({ description: '可见性', enum: StorageVisibilityEnumValues })
  visibility!: IStorageVisibilityEnum

  @ApiProperty({ description: '业务类型', enum: StorageBizEnumValues })
  biz!: IStorageBizEnum

  @ApiProperty({ description: '原始文件名' })
  originalName!: string

  @ApiProperty({ description: '文件类型' })
  contentType!: string

  @ApiProperty({ description: '文件大小（字节）', type: Number })
  size!: number

  @ApiProperty({ description: '上传者 ID' })
  ownerId!: string

  @ApiProperty({ description: '文件内容 SHA-256，用于秒传', type: String, nullable: true })
  hash!: string | null
}
