/**
 * 存储枚举：可见性决定访问方式（公开直连 / 私密签名），业务类型作为对象键的二级前缀。
 */
import { Enum } from 'enum-plus'

export const StorageVisibilityEnum = Enum({
  PUBLIC: { label: '公开', value: 'public' },
  PRIVATE: { label: '私密', value: 'private' },
} as const)

export const StorageVisibilityEnumValues = StorageVisibilityEnum.values

export type IStorageVisibilityEnumValue = typeof StorageVisibilityEnum.valueType

export const StorageBizEnum = Enum({
  AVATAR: { label: '头像', value: 'avatars' },
  IMAGE: { label: '图片', value: 'images' },
  DOCUMENT: { label: '文档', value: 'documents' },
  ATTACHMENT: { label: '附件', value: 'attachments' },
} as const)

export const StorageBizEnumValues = StorageBizEnum.values

export type IStorageBizEnumValue = typeof StorageBizEnum.valueType
