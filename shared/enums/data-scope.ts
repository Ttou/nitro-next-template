import { Enum } from 'enum-plus'

/**
 * 数据范围
 *
 * 作用于「可见哪些数据」，按角色配置，多角色取并集（任一角为全部则不受限）
 */
export const DataScopeEnum = Enum({
  ALL: { label: '全部数据', value: 'all' },
  CUSTOM: { label: '自定义数据', value: 'custom' },
  DEPT: { label: '本部门数据', value: 'dept' },
  DEPT_AND_CHILD: { label: '本部门及以下数据', value: 'deptAndChild' },
  SELF: { label: '仅本人数据', value: 'self' },
} as const)

export const DataScopeEnumValues = DataScopeEnum.values

export type IDataScopeEnumValue = typeof DataScopeEnum.valueType
