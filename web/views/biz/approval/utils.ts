/**
 * 审批页面共用的小工具：状态标签渲染、时间格式化、表单值与日志详情展示。
 *
 * 状态取值来自 `shared/enums/approval.ts`，与接口返回的字符串一一对应；
 * 标签配色集中在这里，避免各页面各写一套。
 */
import type { IApprovalDelegationStatusEnum, IApprovalInstanceStatusEnum, IApprovalLogActionEnum, IApprovalTaskStatusEnum } from '~shared/enums'
import dayjs from 'dayjs'
import { ElTag } from 'element-plus'
import { h } from 'vue'
import { ApprovalDelegationStatusEnum, ApprovalInstanceStatusEnum, ApprovalLogActionEnum, ApprovalTaskStatusEnum } from '~shared/enums'

const instanceStatusLabels = new Map(ApprovalInstanceStatusEnum.items.map(item => [item.value, item.label]))
const taskStatusLabels = new Map(ApprovalTaskStatusEnum.items.map(item => [item.value, item.label]))
const logActionLabels = new Map(ApprovalLogActionEnum.items.map(item => [item.value, item.label]))
const delegationStatusLabels = new Map(ApprovalDelegationStatusEnum.items.map(item => [item.value, item.label]))

const INSTANCE_STATUS_TAG_TYPE: Record<string, 'primary' | 'success' | 'info' | 'danger'> = {
  PENDING: 'primary',
  APPROVED: 'success',
  REJECTED: 'danger',
  CANCELED: 'info',
}

const TASK_STATUS_TAG_TYPE: Record<string, 'primary' | 'success' | 'info' | 'danger' | 'warning'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  SKIPPED: 'info',
  CANCELED: 'info',
}

const DELEGATION_STATUS_TAG_TYPE: Record<string, 'success' | 'info' | 'danger' | 'warning'> = {
  NOT_STARTED: 'info',
  ACTIVE: 'success',
  EXPIRED: 'warning',
  DISABLED: 'danger',
}

/** 统一的日期时间展示，空值显示为 - */
export function formatTime(value?: string | Date | null): string {
  return value
    ? dayjs(value).format('YYYY-MM-DD HH:mm')
    : '-'
}

export function instanceStatusLabel(status?: string | null): string {
  return status
    ? instanceStatusLabels.get(status as IApprovalInstanceStatusEnum) ?? status
    : '-'
}

export function taskStatusLabel(status?: string | null): string {
  return status
    ? taskStatusLabels.get(status as IApprovalTaskStatusEnum) ?? status
    : '-'
}

export function logActionLabel(action?: string | null): string {
  return action
    ? logActionLabels.get(action as IApprovalLogActionEnum) ?? action
    : '-'
}

/** 实例状态标签配色 */
export function instanceStatusTagType(status?: string | null) {
  return INSTANCE_STATUS_TAG_TYPE[status ?? ''] ?? 'info'
}

/** 任务状态标签配色 */
export function taskStatusTagType(status?: string | null) {
  return TASK_STATUS_TAG_TYPE[status ?? ''] ?? 'info'
}

/** 实例状态标签：列表与详情共用 */
export function renderInstanceStatus(status?: string | null) {
  return h(ElTag, {
    type: instanceStatusTagType(status),
  }, () => instanceStatusLabel(status))
}

/** 任务状态标签：待办 / 已办 / 节点进度共用 */
export function renderTaskStatus(status?: string | null) {
  return h(ElTag, {
    type: taskStatusTagType(status),
  }, () => taskStatusLabel(status))
}

export function delegationStatusLabel(status?: string | null): string {
  return status
    ? delegationStatusLabels.get(status as IApprovalDelegationStatusEnum) ?? status
    : '-'
}

/** 委托状态标签：启用开关与起止时间实时计算 */
export function renderDelegationStatus(status?: string | null) {
  return h(ElTag, {
    type: DELEGATION_STATUS_TAG_TYPE[status ?? ''] ?? 'info',
  }, () => delegationStatusLabel(status))
}

/** 日志里的详情字段（节点名、审批意见），非对象时返回空 */
export function readLogDetail(detail: unknown): Record<string, unknown> {
  return detail && typeof detail === 'object'
    ? detail as Record<string, unknown>
    : {}
}
