import { defineEntity, p } from '@mikro-orm/core'
import { StorageBizEnumValues, StorageVisibilityEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 存储文件表 sys_storage_file：一行对应存储中的一个对象。
 *
 * key 全局唯一；hash 为文件内容 SHA-256，用于秒传与去重。
 */
const SysStorageFileEntitySchema = defineEntity({
  name: 'SysStorageFileEntity',
  tableName: 'sys_storage_file',
  extends: BaseEntity,
  properties: {
    key: p.string().unique(),
    visibility: p.enum(StorageVisibilityEnumValues),
    biz: p.enum(StorageBizEnumValues),
    originalName: p.string(),
    contentType: p.string(),
    /** 文件大小，单位字节 */
    size: p.integer(),
    ownerId: p.string().index(),
    /** 文件内容 SHA-256，用于秒传与去重 */
    hash: p.string().length(64).nullable().index(),
  },
})

export class SysStorageFileEntity extends SysStorageFileEntitySchema.class {}

SysStorageFileEntitySchema.setClass(SysStorageFileEntity)
