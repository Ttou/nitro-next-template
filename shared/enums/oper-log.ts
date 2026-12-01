/**
 * 操作日志业务类型：数值编码需与数据库 businessType 列保持一致。
 */
import { Enum } from 'enum-plus'

export const OperLogBusinessTypeEnum = Enum({
  OTHER: { label: '其它', value: '0' },
  INSERT: { label: '新增', value: '1' },
  UPDATE: { label: '修改', value: '2' },
  DELETE: { label: '删除', value: '3' },
  GRANT: { label: '授权', value: '4' },
  EXPORT: { label: '导出', value: '5' },
  IMPORT: { label: '导入', value: '6' },
  FORCE: { label: '强退', value: '7' },
  CLEAN: { label: '清空', value: '8' },
  UPLOAD: { label: '上传', value: '9' },
} as const)

export const OperLogBusinessTypeEnumMap = OperLogBusinessTypeEnum.toMap({ keySelector: 'key', valueSelector: 'value' })

export const OperLogBusinessTypeEnumValues = OperLogBusinessTypeEnum.values

export type IOperLogBusinessTypeEnum = typeof OperLogBusinessTypeEnum.valueType
