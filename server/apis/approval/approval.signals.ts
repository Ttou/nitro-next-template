import { WorkflowSignal } from '@nestjs/workflows'

/** 一次审批动作：同意 / 驳回，由 HTTP 端点写入任务后发送给工作流 */
export interface ApprovalDecisionPayload {
  instanceId: string
  nodeOrder: number
  /** 产生这次决策的任务，同时作为 signal 的去重 id */
  taskId: string
  action: 'APPROVED' | 'REJECTED'
  operatorId: string
  comment?: string
}

/** 同一个常量供端点发送与工作流等待，名字无法拼错 */
export const approvalDecision = new WorkflowSignal<ApprovalDecisionPayload>('approval.decision')

/**
 * 等待与发送共用的关联 key：同一个实例的不同节点互不串信号。
 *
 * 工作流的 `waitForAny` 只接收 key 相同的 signal，HTTP 端点发送时必须用同一个函数。
 */
export function approvalDecisionKey(instanceId: string, nodeOrder: number): string {
  return `${instanceId}:${nodeOrder}`
}
