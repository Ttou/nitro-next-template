import type { IStorageBizEnum, IStorageVisibilityEnum } from '../../shared/enums/index.ts'
import { Entity, Enum, Property } from '@mikro-orm/decorators/legacy'
import { StorageBizEnumValues, StorageVisibilityEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 存储文件表 sys_storage_file：一行对应存储中的一个对象。
 *
 * key 全局唯一；hash 为文件内容 SHA-256，用于秒传与去重。
 */
@Entity({ tableName: 'sys_storage_file' })
export class SysStorageFileEntity extends BaseEntity {
  @Property({ type: 'string', unique: true })
  key!: string

  @Enum({
    items: () => StorageVisibilityEnumValues,
  })
  visibility!: IStorageVisibilityEnum

  @Enum({
    items: () => StorageBizEnumValues,
  })
  biz!: IStorageBizEnum

  @Property({ type: 'string' })
  originalName!: string

  @Property({ type: 'string' })
  contentType!: string

  /** 文件大小，单位字节 */
  @Property({ type: 'integer' })
  size!: number

  @Property({ type: 'string', index: true })
  ownerId!: string

  /** 文件内容 SHA-256，用于秒传与去重 */
  @Property({
    type: 'string',
    length: 64,
    nullable: true,
    index: true,
  })
  hash?: string | null
}
