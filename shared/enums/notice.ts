/**
 * 通知公告枚举：类型区分通知与公告，状态控制是否对用户可见。
 */
import { Enum } from 'enum-plus'

export const NoticeTypeEnum = Enum({
  NOTIFICATION: { label: '通知', value: '1' },
  ANNOUNCEMENT: { label: '公告', value: '2' },
} as const)

export const NoticeTypeEnumValues = NoticeTypeEnum.values

export type INoticeTypeEnumValue = typeof NoticeTypeEnum.valueType

export const NoticeStatusEnum = Enum({
  NORMAL: { label: '正常', value: '0' },
  CLOSED: { label: '关闭', value: '1' },
} as const)

export const NoticeStatusEnumValues = NoticeStatusEnum.values

export type INoticeStatusEnumValue = typeof NoticeStatusEnum.valueType
