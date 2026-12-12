import type { IApprovalApproverTypeEnum, IApprovalMultiModeEnum } from '../enums/index.ts'
import type { IApprovalNodeCondition } from './approval.ts'

/** 流程图结构版本：后续结构升级时递增，服务端按版本校验 */
export const APPROVAL_FLOW_GRAPH_VERSION = 1

/** 阶段 A 只开放开始 / 审批 / 结束；抄送节点预留给阶段 B */
export type IApprovalFlowNodeType = 'start' | 'approval' | 'end'

/** 画布视口：只用于回显，不参与脏检查 */
export interface IApprovalFlowViewport {
  x: number
  y: number
  zoom: number
}

/** 审批节点配置：与模板节点表的字段一一对应 */
export interface IApprovalFlowNodeData {
  /** 节点名称，审批节点内唯一 */
  name: string
  approverType?: IApprovalApproverTypeEnum
  approverValues?: string[]
  multiMode?: IApprovalMultiModeEnum
  allowTransfer?: boolean
  /** 阶段 A：节点条件仍挂在节点上；阶段 B 会下沉到边 */
  condition?: IApprovalNodeCondition | null
  /** 抄送节点（阶段 B）知会用户 */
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

/** 边条件与优先级：阶段 A 不使用，预留给阶段 B */
export interface IApprovalFlowEdgeData {
  priority?: number
  condition?: IApprovalNodeCondition | null
}

/** 流程图边：阶段 A 只表达线性顺序 */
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
