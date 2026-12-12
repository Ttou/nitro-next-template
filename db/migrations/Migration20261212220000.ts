import type { EntityManager } from '@mikro-orm/core'
import type { IApprovalFlowGraph, IApprovalFlowNode, IApprovalNodeCondition, IApprovalNodeSnapshot } from '../../shared/types/index.ts'
import { Migration } from '@mikro-orm/migrations'
import { SysApprovalInstanceEntity, SysApprovalTaskEntity, SysApprovalTemplateEntity, SysApprovalTemplateNodeEntity } from '../entities/index.ts'
import { ApprovalInstanceStatusEnum } from '../../shared/enums/index.ts'
import { collectApprovalNodes } from '../../shared/utils/approval-flow.ts'

/** 画布节点间距：与前端保持一致，迁移后自动布局不会挤在一起 */
const NODE_STEP = 310
const NODE_Y = 140
const START_ID = 'start'
const END_ID = 'end'

/** 阶段 A 遗留的节点条件：迁移后不再被运行时读取 */
interface ILegacyNodeData {
  name: string
  condition?: IApprovalNodeCondition | null
  [key: string]: unknown
}

interface ILegacyFlowNode {
  id: string
  type: string
  position: { x: number, y: number }
  data: ILegacyNodeData
}

interface ILegacyFlowEdge {
  id: string
  source: string
  target: string
  data?: {
    priority?: number
    condition?: IApprovalNodeCondition | null
  }
}

interface ILegacyFlowGraph {
  version: number
  nodes: ILegacyFlowNode[]
  edges: ILegacyFlowEdge[]
  viewport?: IApprovalFlowGraph['viewport']
}

/** 迁移用的审批节点描述：模板节点表与实例快照共用 */
interface ILegacyApprovalNode {
  id: string
  nodeName: string
  approverType: IApprovalNodeSnapshot['approverType']
  approverValues: string[]
  multiMode: IApprovalNodeSnapshot['multiMode']
  allowTransfer: boolean
  condition?: IApprovalNodeCondition | null
}

/** 旧实例快照：阶段 B 之前没有 nodeId 与 flowGraph */
interface ILegacySnapshot {
  nodes: Array<Omit<IApprovalNodeSnapshot, 'nodeId'> & { nodeId?: string }>
  flowGraph?: ILegacyFlowGraph | null
  [key: string]: unknown
}

/**
 * 审批流程设计器阶段 B 的数据迁移：
 * 1. 历史模板没有流程图时，按节点表生成线性图；
 * 2. 图上遗留的「节点条件」迁移成入边条件，并为前置节点补一条默认旁路；
 * 3. 在途实例的快照补齐流程图与 nodeId，任务补齐 node_id。
 */
export class Migration20261212220000 extends Migration {
  override name = 'Migration20261212220000'

  override async up(): Promise<void> {
    await migrateLegacyApprovalFlow(this.getEntityManager())
  }

  override down(): void {
    // 数据迁移不可逆：旧结构信息在升级过程中已转换
  }
}

/** 供迁移与回归脚本复用 */
export async function migrateLegacyApprovalFlow(em: EntityManager): Promise<void> {
  const templates = await em.find(SysApprovalTemplateEntity, {})

  for (const template of templates) {
    const graph = template.flowGraph as unknown as ILegacyFlowGraph | null

    if (graph) {
      const upgraded = upgradeLegacyGraph(graph)
      template.flowGraph = upgraded as unknown as IApprovalFlowGraph

      continue
    }

    const rows = await em.find(SysApprovalTemplateNodeEntity, {
      templateId: template.id,
    }, {
      orderBy: {
        nodeOrder: 'asc',
      },
    })

    if (rows.length === 0) {
      continue
    }

    template.flowGraph = buildLinearGraph(rows.map(row => ({
      id: `node-${row.id}`,
      nodeName: row.nodeName,
      approverType: row.approverType,
      approverValues: row.approverValues ?? [],
      multiMode: row.multiMode,
      allowTransfer: row.allowTransfer === '1',
      condition: row.condition ?? null,
    }))) as unknown as IApprovalFlowGraph
  }

  await em.flush()

  const instances = await em.find(SysApprovalInstanceEntity, {
    status: ApprovalInstanceStatusEnum.PENDING,
  })

  for (const instance of instances) {
    const snapshot = instance.templateSnapshot as unknown as ILegacySnapshot

    if (!snapshot?.nodes || snapshot.nodes.length === 0) {
      continue
    }

    const hasGraph = Boolean(snapshot.flowGraph)
    const rebuilt = hasGraph
      ? upgradeLegacyGraph(snapshot.flowGraph!)
      : buildLinearGraph(snapshot.nodes.map(node => ({
          id: `legacy-${node.nodeOrder}`,
          nodeName: node.nodeName,
          approverType: node.approverType,
          approverValues: node.approverValues ?? [],
          multiMode: node.multiMode,
          allowTransfer: node.allowTransfer !== false,
        })))
    // 只有按快照重建图时才按顺序补 nodeId；已有图的实例沿用快照里的节点 ID
    const nodeIds = hasGraph
      ? []
      : collectApprovalNodes(rebuilt as unknown as IApprovalFlowGraph).map(node => node.id)
    const nodes = hasGraph
      ? snapshot.nodes.map(node => ({
          ...node,
          nodeId: node.nodeId ?? `legacy-${node.nodeOrder}`,
        }))
      : snapshot.nodes.map((node, index) => ({
          ...node,
          nodeId: nodeIds[index] ?? `legacy-${node.nodeOrder}`,
        }))
    const currentNode = nodes.find(node => node.nodeOrder === instance.currentNodeOrder)

    instance.templateSnapshot = {
      ...snapshot,
      nodes,
      flowGraph: rebuilt,
    } as unknown as typeof instance.templateSnapshot
    instance.currentNodeId = instance.currentNodeId ?? currentNode?.nodeId ?? null

    // 任务用原生更新补齐 node_id：避免历史行的枚举值触发实体校验
    for (const node of nodes) {
      await em.nativeUpdate(SysApprovalTaskEntity, {
        instanceId: instance.id,
        nodeOrder: node.nodeOrder,
      }, {
        nodeId: node.nodeId,
      })
    }
  }

  await em.flush()
}

/**
 * 按审批节点顺序生成线性图：开始 → 节点链 → 结束。
 *
 * 节点条件会在这里转换成入边条件 + 默认旁路，生成后图里不再有节点条件。
 */
function buildLinearGraph(items: ILegacyApprovalNode[]): ILegacyFlowGraph {
  const start: ILegacyFlowNode = {
    id: START_ID,
    type: 'start',
    position: { x: 40, y: NODE_Y },
    data: { name: '开始' },
  }
  const approvalNodes: ILegacyFlowNode[] = items.map((item, index) => ({
    id: item.id,
    type: 'approval',
    position: { x: 40 + (index + 1) * NODE_STEP, y: NODE_Y },
    data: {
      name: item.nodeName,
      approverType: item.approverType,
      approverValues: item.approverValues,
      multiMode: item.multiMode,
      allowTransfer: item.allowTransfer,
      condition: item.condition ?? null,
    },
  }))
  const end: ILegacyFlowNode = {
    id: END_ID,
    type: 'end',
    position: { x: 40 + (items.length + 1) * NODE_STEP, y: NODE_Y },
    data: { name: '结束' },
  }
  const chain = [
    start,
    ...approvalNodes,
    end,
  ].map(node => node.id)
  const edges: ILegacyFlowEdge[] = chain.slice(0, -1).map((source, index) => ({
    id: `${source}->${chain[index + 1]}`,
    source,
    target: chain[index + 1]!,
  }))

  return upgradeLegacyGraph({
    version: 1,
    nodes: [
      start,
      ...approvalNodes,
      end,
    ],
    edges,
  })
}

/**
 * 节点条件 → 入边条件 + 默认旁路。
 *
 * 线性图里前置节点只有一条出边，加一条「前置 → 后继」的默认边即可保持
 * 「条件不满足就跳过该节点」的执行效果；无法安全转换时直接丢弃该条件。
 */
function upgradeLegacyGraph(graph: ILegacyFlowGraph): ILegacyFlowGraph {
  const legacyConditions = new Map<string, IApprovalNodeCondition>()

  for (const node of graph.nodes) {
    if (node.type === 'approval' && node.data.condition?.field) {
      legacyConditions.set(node.id, node.data.condition)
    }
  }

  const edges = graph.edges.map(edge => ({
    ...edge,
    ...(edge.data
      ? {
          data: {
            ...edge.data,
          },
        }
      : {}),
  }))
  const nodes = graph.nodes.map((node) => {
    if (!legacyConditions.has(node.id)) {
      return node
    }

    const { condition, ...rest } = node.data

    return {
      ...node,
      data: rest,
    }
  })

  if (legacyConditions.size === 0) {
    return {
      ...graph,
      nodes,
      edges,
    }
  }

  const incoming = new Map<string, ILegacyFlowEdge[]>()
  const outgoing = new Map<string, ILegacyFlowEdge[]>()

  for (const edge of edges) {
    incoming.set(edge.target, [
      ...incoming.get(edge.target) ?? [],
      edge,
    ])
    outgoing.set(edge.source, [
      ...outgoing.get(edge.source) ?? [],
      edge,
    ])
  }

  const added: ILegacyFlowEdge[] = []

  for (const [nodeId, condition] of legacyConditions) {
    const incomingEdges = incoming.get(nodeId) ?? []
    const outgoingEdges = outgoing.get(nodeId) ?? []
    const onlyIncoming = incomingEdges[0]

    if (incomingEdges.length !== 1
      || outgoingEdges.length !== 1
      || !onlyIncoming
      || onlyIncoming.data?.condition) {
      continue
    }

    onlyIncoming.data = {
      ...onlyIncoming.data,
      condition,
    }

    const successorId = outgoingEdges[0]!.target
    const exists = edges.some(edge => edge.source === onlyIncoming.source && edge.target === successorId)
      || added.some(edge => edge.source === onlyIncoming.source && edge.target === successorId)

    if (!exists) {
      added.push({
        id: `${onlyIncoming.source}->${successorId}`,
        source: onlyIncoming.source,
        target: successorId,
      })
    }
  }

  return {
    ...graph,
    nodes,
    edges: [
      ...edges,
      ...added,
    ],
  }
}
