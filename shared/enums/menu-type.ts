/**
 * 菜单类型：C-菜单、F-按钮、M-目录。
 *
 * 单字母取值沿用若依约定，需与数据库 menuType 列保持一致。
 */
import { Enum } from 'enum-plus'

export const MenuTypeEnum = Enum({
  MENU: { label: '菜单', value: 'C' },
  BUTTON: { label: '按钮', value: 'F' },
  FOLDER: { label: '目录', value: 'M' },
} as const)

export const MenuTypeEnumMap = MenuTypeEnum.toMap({ keySelector: 'key', valueSelector: 'value' })

export const MenuTypeEnumValues = MenuTypeEnum.values

export type IMenuTypeEnum = typeof MenuTypeEnum.valueType
