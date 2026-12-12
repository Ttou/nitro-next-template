/**
 * 工作流名：`@Workflow()` 与 `client.start()` 共用，避免两处字符串写岔。
 */
export const APPROVAL_WORKFLOW_NAME = 'approval-instance'

/** 周期性审批工作流：由调度按 cron 触发，每次运行生成一张审批实例 */
export const APPROVAL_PERIODIC_WORKFLOW_NAME = 'approval-periodic'

/**
 * 步骤名前缀。
 *
 * 步骤名是流程合同：有在途实例后不可改名（改名等价于换了一个新步骤）。
 * 另外一次 run 内每个名字只能出现一次，循环里必须拼上轮次（`wait-decision:0`）。
 */
export const APPROVAL_STEPS = {
  loadInstance: 'load-instance',
  loadReminderSettings: 'load-reminder-settings',
  waitDecision: 'wait-decision',
  applyDecision: 'apply-decision',
  notifyReminder: 'notify-reminder',
  escalateReminder: 'escalate-reminder',
} as const

/** 循环里的步骤 / 等待名：轮次不同名字不同，重放时按顺序对上 */
export function roundStepName(step: string, round: number): string {
  return `${step}:${round}`
}

/**
 * 业务表冗余的工作流状态（`sys_approval_instance.workflow_status`），仅列表排障用。
 *
 * 由业务写入点与工作流事件共同维护：发起时 `running`、实例结束时 `completed`、撤回成功后 `cancelled`、
 * 工作流失败时 `failed`（`WorkflowEvents` 监听）。真实状态始终以 `client.getStatus()` 的 journal 为准。
 */
export const APPROVAL_WORKFLOW_STATUS = {
  running: 'running',
  completed: 'completed',
  cancelled: 'cancelled',
  failed: 'failed',
} as const
