/**
 * 编排层在步骤之间传递的状态。
 *
 * 只放工作流需要的字段，且全部可 JSON 序列化：step 的结果会进 journal，
 * `Date` / `Map` / class 实例在重放时会变样。
 */
export interface IApprovalWorkflowState {
  instanceId: string
  /** 当前节点在流程图中的 ID；旧实例为空，按 `nodeOrder` 顺延 */
  nodeId?: string | null
  /** 当前等待处理的节点序号 */
  nodeOrder: number
  nodeName: string
}
