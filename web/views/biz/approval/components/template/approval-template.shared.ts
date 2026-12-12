import type { IApprovalConditionOperatorEnum, IApprovalMultiModeEnum } from '~shared/enums'
import type { IApprovalNodeCondition } from '~shared/types'
import { ApprovalApproverTypeEnum, ApprovalConditionOperatorEnum, ApprovalMultiModeEnum } from '~shared/enums'
import { generateId } from '~shared/utils'

/** 模板基本信息表单 */
export interface BasicForm {
  templateKey: string
  templateName: string
  category: string
  remark: string
  isAvailable: boolean
}

/** 周期性发起配置 */
export interface PeriodicForm {
  enabled: boolean
  cron: string
  applicantId: string
}

/** 审批节点编辑行 */
export interface NodeRow {
  /** 与流程图节点对应的稳定 ID，切换视图时用于保留位置 */
  flowId: string
  nodeName: string
  approverType: 'USER' | 'ROLE' | 'SELF_SELECT' | 'DEPT_LEADER'
  approverValues: string[]
  multiMode: IApprovalMultiModeEnum
  allowTransfer: boolean
  /** 条件字段，与运算符同时为空表示无条件 */
  conditionField: string
  conditionOperator: IApprovalConditionOperatorEnum | ''
  /** 比较值：in / notIn 用逗号分隔多个值 */
  conditionValue: string
}

/** 条件字段候选：附选项，带选项的字段用下拉选择比较值 */
export interface ConditionFieldOption {
  label: string
  value: string
  options: SelectOption[]
}

/** 下拉选项：用户、角色、字典、表单选项共用 */
export interface SelectOption {
  label: string
  value: string
}

/** 界面上可选的审批人类型：自选与部门主管都在提交时解析，其余由模板指定 */
export const APPROVER_TYPE_OPTIONS = ApprovalApproverTypeEnum.items

/** cron 编辑器需要可解析的初始值：默认每天 03:00，与定时任务内置默认保持一致 */
export const DEFAULT_CRON_EXPRESSION = '0 0 3 * * *'

/** 新建节点行的默认值 */
export function createNodeRow(): NodeRow {
  return {
    flowId: generateId(),
    nodeName: '',
    approverType: 'USER',
    approverValues: [],
    multiMode: ApprovalMultiModeEnum.ANY,
    allowTransfer: true,
    conditionField: '',
    conditionOperator: '',
    conditionValue: '',
  }
}

/** 兼容历史 5 段 cron：编辑器按 6 段（含秒）解析，补一个秒位 */
export function normalizeCronExpression(value: string) {
  const expression = value.trim()
  const segments = expression.split(/\s+/)

  return segments.length === 5
    ? `0 ${expression}`
    : expression
}

/** 需要填写比较值的运算符：为空 / 不为空不需要 */
export function needsConditionValue(operator: IApprovalConditionOperatorEnum | '') {
  return Boolean(operator)
    && operator !== ApprovalConditionOperatorEnum.EMPTY
    && operator !== ApprovalConditionOperatorEnum.NOT_EMPTY
}

/** 数值运算符：比较值必须是数字 */
export function isNumericOperator(operator: IApprovalConditionOperatorEnum | '') {
  return operator === ApprovalConditionOperatorEnum.GT
    || operator === ApprovalConditionOperatorEnum.GTE
    || operator === ApprovalConditionOperatorEnum.LT
    || operator === ApprovalConditionOperatorEnum.LTE
}

/** 多值运算符：属于 / 不属于需要选择多个值 */
export function isMultiValueOperator(operator: IApprovalConditionOperatorEnum | '') {
  return operator === ApprovalConditionOperatorEnum.IN
    || operator === ApprovalConditionOperatorEnum.NOT_IN
}

/** 比较值字符串拆成数组，兼容中英文逗号 */
export function readConditionValues(value: string) {
  return value
    ? value.split(/[,，]/).map(item => item.trim()).filter(Boolean)
    : []
}

/** 选择结果写回字符串，与手工输入的存储格式保持一致 */
export function writeConditionValues(value: unknown) {
  return (Array.isArray(value)
    ? value
    : [value])
    .filter(item => item !== undefined && item !== null && item !== '')
    .map(item => String(item))
    .join(',')
}

/** 节点行 → 接口条件结构：节点表与流程图共用 */
export function toApprovalNodeCondition(row: NodeRow): IApprovalNodeCondition | null {
  if (!row.conditionField || !row.conditionOperator) {
    return null
  }

  return {
    field: row.conditionField,
    operator: row.conditionOperator,
    ...(needsConditionValue(row.conditionOperator)
      ? {
          value: isMultiValueOperator(row.conditionOperator)
            ? readConditionValues(row.conditionValue)
            : row.conditionValue.trim(),
        }
      : {}),
  }
}

/** 接口条件结构 → 节点行条件字段：用于流程图回填节点表 */
export function fromApprovalNodeCondition(condition?: IApprovalNodeCondition | null) {
  return {
    conditionField: condition?.field ?? '',
    conditionOperator: (condition?.operator ?? '') as IApprovalConditionOperatorEnum | '',
    conditionValue: condition
      ? Array.isArray(condition.value)
        ? condition.value.join(',')
        : condition.value ?? ''
      : '',
  }
}
