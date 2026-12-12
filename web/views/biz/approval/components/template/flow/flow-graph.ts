/**
 * 流程图与节点表之间的转换、布局与校验。
 *
 * 阶段 A 的运行时仍以节点表为准：画布只负责编辑体验，保存前统一归一化成
 * 「开始 → 审批节点链 → 结束」，再交给现有模板保存逻辑。
 */
import type { IApprovalFlowGraph, IApprovalFlowNode, IApprovalFlowNodeData } from '~shared/types'
import type { NodeRow } from '../approval-template.shared'
import dagre from '@dagrejs/dagre'
import { ApprovalMultiModeEnum } from '~shared/enums'
import { generateId, getLinearApprovalNodes, validateApprovalFlowGraph } from '~shared/utils'
import { fromApprovalNodeCondition, toApprovalNodeCondition } from '../approval-template.shared'

/** 与流程图画布上的节点卡片尺寸保持一致，供自动布局使用 */
const NODE_WIDTH = 220
const NODE_HEIGHT = 84
const HORIZONTAL_GAP = 90
const DEFAULT_Y = 140
const START_ID = 'start'
const END_ID = 'end'

/** 默认审批节点配置 */
export function createApprovalNodeData(index: number): IApprovalFlowNodeData {
  return {
    name: `审批节点 ${index}`,
    approverType: 'USER',
    approverValues: [],
    multiMode: ApprovalMultiModeEnum.ANY,
    allowTransfer: true,
    condition: null,
  }
}

/** 新节点插入位置：排在最后一个审批节点右侧 */
export function nextApprovalPosition(graph: IApprovalFlowGraph) {
  const approvals = graph.nodes.filter(node => node.type === 'approval')
  const last = approvals[approvals.length - 1]

  return {
    x: (last?.position.x ?? 40) + NODE_WIDTH + HORIZONTAL_GAP,
    y: last?.position.y ?? DEFAULT_Y,
  }
}

/** 节点表 → 线性流程图；已有画布时保留同 ID 节点的位置 */
export function buildFlowGraphFromNodes(rows: NodeRow[], existing?: IApprovalFlowGraph | null): IApprovalFlowGraph {
  const usedIds = new Set<string>()

  for (const row of rows) {
    if (!row.flowId || usedIds.has(row.flowId)) {
      row.flowId = generateId()
    }

    usedIds.add(row.flowId)
  }

  const existingNodeMap = new Map((existing?.nodes ?? []).map(node => [node.id, node]))
  const startPosition = existingNodeMap.get(START_ID)?.position ?? { x: 40, y: DEFAULT_Y }
  const endPosition = existingNodeMap.get(END_ID)?.position ?? {
    x: 40 + (rows.length + 1) * (NODE_WIDTH + HORIZONTAL_GAP),
    y: DEFAULT_Y,
  }
  const approvalNodes: IApprovalFlowNode[] = rows.map((row, index) => ({
    id: row.flowId,
    type: 'approval',
    position: existingNodeMap.get(row.flowId)?.position ?? {
      x: 40 + (index + 1) * (NODE_WIDTH + HORIZONTAL_GAP),
      y: DEFAULT_Y,
    },
    data: {
      name: row.nodeName,
      approverType: row.approverType,
      approverValues: [...row.approverValues],
      multiMode: row.multiMode,
      allowTransfer: row.allowTransfer,
      condition: toApprovalNodeCondition(row),
    },
  }))
  const nodes: IApprovalFlowNode[] = [
    {
      id: START_ID,
      type: 'start',
      position: startPosition,
      data: { name: '开始' },
    },
    ...approvalNodes,
    {
      id: END_ID,
      type: 'end',
      position: endPosition,
      data: { name: '结束' },
    },
  ]
  const chain = nodes.map(node => node.id)
  const edges = chain.slice(0, -1).map((source, index) => ({
    id: `${source}->${chain[index + 1]}`,
    source,
    target: chain[index + 1]!,
  }))

  return {
    version: 1,
    nodes,
    edges,
    viewport: existing?.viewport,
  }
}

/** 流程图 → 节点表：按线性顺序取审批节点，保留原行的非图字段 */
export function normalizeFlowGraphToNodes(graph: IApprovalFlowGraph, currentRows: NodeRow[]): NodeRow[] {
  const ordered = getLinearApprovalNodes(graph)

  if (ordered.length === 0) {
    return currentRows
  }

  return ordered.map((node, index) => {
    const approverValues = node.data.approverValues ?? []

    return {
      flowId: node.id,
      nodeName: node.data.name || `审批节点 ${index + 1}`,
      approverType: node.data.approverType ?? 'USER',
      approverValues: [...approverValues],
      multiMode: node.data.multiMode === ApprovalMultiModeEnum.ALL
        ? ApprovalMultiModeEnum.ALL
        : ApprovalMultiModeEnum.ANY,
      allowTransfer: node.data.allowTransfer ?? true,
      ...fromApprovalNodeCondition(node.data.condition),
    }
  })
}

/** 校验流程图：后端为最终权威，前端提前提示 */
export function validateFlowGraph(graph: IApprovalFlowGraph, formFields: Set<string>): string | null {
  return validateApprovalFlowGraph(graph, { formFields })
}

/** 自动布局：dagre 分层，从左到右 */
export function autoLayoutFlowGraph(graph: IApprovalFlowGraph): IApprovalFlowGraph {
  const layout = new dagre.graphlib.Graph()

  layout.setGraph({
    rankdir: 'LR',
    nodesep: 40,
    ranksep: HORIZONTAL_GAP,
    marginx: 20,
    marginy: 20,
  })
  layout.setDefaultEdgeLabel(() => ({}))

  for (const node of graph.nodes) {
    layout.setNode(node.id, {
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
    })
  }

  for (const edge of graph.edges) {
    layout.setEdge(edge.source, edge.target)
  }

  dagre.layout(layout)

  return {
    ...graph,
    nodes: graph.nodes.map((node) => {
      const point = layout.node(node.id) as { x: number, y: number } | undefined

      return point
        ? {
            ...node,
            position: {
              x: point.x - NODE_WIDTH / 2,
              y: point.y - NODE_HEIGHT / 2,
            },
          }
        : node
    }),
  }
}

/** 脏检查签名：包含位置与配置，排除视口 */
export function flowGraphSignature(graph?: IApprovalFlowGraph | null) {
  if (!graph) {
    return ''
  }

  return JSON.stringify({
    version: graph.version,
    nodes: graph.nodes.map(node => ({
      id: node.id,
      type: node.type,
      position: node.position,
      data: node.data,
    })),
    edges: graph.edges.map(edge => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      data: edge.data,
    })),
  })
}
