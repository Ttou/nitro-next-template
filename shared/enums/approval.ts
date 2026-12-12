/**
 * 审批枚举：模板节点审批人类型、或签/会签、实例与任务状态、流转动作。
 *
 * 取值直接存库（MySQL enum），改名等同于数据迁移。
 */
import { Enum } from 'enum-plus'

/** 节点审批人来源 */
export const ApprovalApproverTypeEnum = Enum({
  USER: { label: '指定用户', value: 'USER' },
  ROLE: { label: '指定角色', value: 'ROLE' },
  DEPT_LEADER: { label: '部门主管', value: 'DEPT_LEADER' },
  SELF_SELECT: { label: '发起人自选', value: 'SELF_SELECT' },
} as const)

export const ApprovalApproverTypeEnumValues = ApprovalApproverTypeEnum.values

export type IApprovalApproverTypeEnum = typeof ApprovalApproverTypeEnum.valueType

/** 多人审批模式：或签（任一通过）/ 会签（全部通过） */
export const ApprovalMultiModeEnum = Enum({
  ANY: { label: '或签', value: 'ANY' },
  ALL: { label: '会签', value: 'ALL' },
} as const)

export const ApprovalMultiModeEnumValues = ApprovalMultiModeEnum.values

export type IApprovalMultiModeEnum = typeof ApprovalMultiModeEnum.valueType

/** 节点条件运算符：按表单值决定节点是否参与审批 */
export const ApprovalConditionOperatorEnum = Enum({
  EQ: { label: '等于', value: 'eq' },
  NE: { label: '不等于', value: 'ne' },
  GT: { label: '大于', value: 'gt' },
  GTE: { label: '大于等于', value: 'gte' },
  LT: { label: '小于', value: 'lt' },
  LTE: { label: '小于等于', value: 'lte' },
  IN: { label: '属于', value: 'in' },
  NOT_IN: { label: '不属于', value: 'notIn' },
  EMPTY: { label: '为空', value: 'empty' },
  NOT_EMPTY: { label: '不为空', value: 'notEmpty' },
} as const)

export const ApprovalConditionOperatorEnumValues = ApprovalConditionOperatorEnum.values

export type IApprovalConditionOperatorEnum = typeof ApprovalConditionOperatorEnum.valueType

/** 审批实例状态 */
export const ApprovalInstanceStatusEnum = Enum({
  PENDING: { label: '审批中', value: 'PENDING' },
  APPROVED: { label: '已通过', value: 'APPROVED' },
  REJECTED: { label: '已驳回', value: 'REJECTED' },
  CANCELED: { label: '已撤回', value: 'CANCELED' },
} as const)

export const ApprovalInstanceStatusEnumValues = ApprovalInstanceStatusEnum.values

export type IApprovalInstanceStatusEnum = typeof ApprovalInstanceStatusEnum.valueType

/** 审批任务状态：SKIPPED 用于会签中其他人已通过、CANCELED 用于实例被撤回 */
export const ApprovalTaskStatusEnum = Enum({
  PENDING: { label: '待审批', value: 'PENDING' },
  APPROVED: { label: '已同意', value: 'APPROVED' },
  REJECTED: { label: '已驳回', value: 'REJECTED' },
  SKIPPED: { label: '已跳过', value: 'SKIPPED' },
  CANCELED: { label: '已取消', value: 'CANCELED' },
} as const)

export const ApprovalTaskStatusEnumValues = ApprovalTaskStatusEnum.values

export type IApprovalTaskStatusEnum = typeof ApprovalTaskStatusEnum.valueType

/**
 * 审批委托状态：由启用开关与起止时间实时计算，不落库
 */
export const ApprovalDelegationStatusEnum = Enum({
  NOT_STARTED: { label: '未开始', value: 'NOT_STARTED' },
  ACTIVE: { label: '生效中', value: 'ACTIVE' },
  EXPIRED: { label: '已过期', value: 'EXPIRED' },
  DISABLED: { label: '已停用', value: 'DISABLED' },
} as const)

export const ApprovalDelegationStatusEnumValues = ApprovalDelegationStatusEnum.values

export type IApprovalDelegationStatusEnum = typeof ApprovalDelegationStatusEnum.valueType

/** 流转日志动作 */
export const ApprovalLogActionEnum = Enum({
  SUBMIT: { label: '提交', value: 'SUBMIT' },
  APPROVE: { label: '同意', value: 'APPROVE' },
  REJECT: { label: '驳回', value: 'REJECT' },
  CANCEL: { label: '撤回', value: 'CANCEL' },
  TRANSFER: { label: '转交', value: 'TRANSFER' },
  CC: { label: '抄送', value: 'CC' },
  ADD_SIGNER: { label: '加签', value: 'ADD_SIGNER' },
  SKIP_NODE: { label: '跳过节点', value: 'SKIP_NODE' },
} as const)

export const ApprovalLogActionEnumValues = ApprovalLogActionEnum.values

export type IApprovalLogActionEnum = typeof ApprovalLogActionEnum.valueType
