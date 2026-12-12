import type { IApprovalApproverTypeEnum, IApprovalMultiModeEnum } from '../enums/index.ts'
import type { IApprovalNodeCondition } from './approval.ts'
/** 流程图结构版本：后续结构升级时递增，服务端按版本校验 */
export const APPROVAL_FLOW_GRAPH_VERSION = 1

/** 节点类型：开始 / 审批 / 抄送 / 结束 */
export type IApprovalFlowNodeType = 'start' | 'approval' | 'cc' | 'end'

/** 画布视口：只用于回显，不参与脏检查 */
export interface IApprovalFlowViewport {
  x: number
  y: number
  zoom: number
}

/** 节点配置：审批节点对应模板节点表字段，抄送节点只保存知会用户 */
export interface IApprovalFlowNodeData {
  /** 节点名称，审批节点内唯一 */
  name: string
  approverType?: IApprovalApproverTypeEnum
  approverValues?: string[]
  multiMode?: IApprovalMultiModeEnum
  allowTransfer?: boolean
  /** 抄送节点知会用户，只知会不产生待办 */
  ccUserIds?: string[]
}

/** 流程图节点：结构兼容 Vue Flow 的 Node */
export interface IApprovalFlowNode {
  /** 稳定 ID：保存后不随节点位置或顺序变化 */
  id: string
  type: IApprovalFlowNodeType
  position: {
    x: number
    y: number
  }
  data: IApprovalFlowNodeData
}

/** 出边条件与优先级：同源多条出边时按优先级匹配条件，无条件边为默认边 */
export interface IApprovalFlowEdgeData {
  /** 条件边的匹配顺序，越小越先匹配；未设置按 0 处理 */
  priority?: number
  /** 边条件，为空表示默认边（兜底） */
  condition?: IApprovalNodeCondition | null
}

/** 流程图边：同源多条出边表示分支，条件为空的那条是默认边 */
export interface IApprovalFlowEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string | null
  targetHandle?: string | null
  data?: IApprovalFlowEdgeData
}

/** 模板流程图：随模板保存，编辑态与运行态快照共用 */
export interface IApprovalFlowGraph {
  version: number
  nodes: IApprovalFlowNode[]
  edges: IApprovalFlowEdge[]
  viewport?: IApprovalFlowViewport
}
