import type { SysStorageFileEntity } from '~db/entities/sys-storage-file.entity'
import type { EntityDtoSchema } from './entity-constraint'
import { z } from 'zod'
import { StorageBizEnumValues, StorageVisibilityEnumValues } from '~shared/enums'
import { defineSchema, enumField, lazySchema } from '~shared/utils'
import { baseEntitySchema } from './base.dto'

/**
 * 存储文件
 */
export const sysStorageFileEntitySchema = lazySchema(() => ((defineSchema(baseEntitySchema().extend({
  key: z.string().describe('存储路径'),
  visibility: enumField(StorageVisibilityEnumValues).describe('可见性'),
  biz: enumField(StorageBizEnumValues).describe('业务类型'),
  originalName: z.string().describe('原始文件名'),
  contentType: z.string().describe('文件类型'),
  size: z.number().int().describe('文件大小（字节）'),
  ownerId: z.string().describe('上传者 ID'),
  hash: z.string().nullish().describe('文件内容 SHA-256，用于秒传'),
}), { id: 'SysStorageFileEntityDto' })) satisfies EntityDtoSchema<SysStorageFileEntity>))

export type SysStorageFileEntityDto = z.infer<ReturnType<typeof sysStorageFileEntitySchema>>
