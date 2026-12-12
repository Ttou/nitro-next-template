import type { IApprovalFlowGraph, IApprovalFlowNode } from '../types/index.ts'
import { ApprovalApproverTypeEnum, ApprovalConditionOperatorEnum, ApprovalMultiModeEnum } from '../enums/index.ts'

/** 画布节点 / 边上限：超过说明模板拆分不合理，保存时直接拦截 */
const MAX_FLOW_NODES = 201
const MAX_FLOW_EDGES = 200
/** 单个节点条件最多比较值数量，与节点表校验保持一致 */
const MAX_CONDITION_VALUES = 50

/** 流程图校验上下文：条件字段需要与表单设计器对齐 */
export interface IApprovalFlowValidationOptions {
  /** 当前表单里的字段名集合；不传时跳过条件字段存在性校验 */
  formFields?: Set<string>
}

/** 校验流程图结构，返回第一条错误信息；通过返回 null */
export function validateApprovalFlowGraph(
  graph: IApprovalFlowGraph | null | undefined,
  options: IApprovalFlowValidationOptions = {},
): string | null {
  if (!graph || typeof graph !== 'object') {
    return '流程图不存在'
  }

  if (!Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
    return '流程图结构不正确'
  }

  if (graph.nodes.length === 0) {
    return '流程图至少需要一个开始节点和一个结束节点'
  }

  if (graph.nodes.length > MAX_FLOW_NODES) {
    return `流程图节点不能超过 ${MAX_FLOW_NODES} 个，请拆分模板`
  }

  if (graph.edges.length > MAX_FLOW_EDGES) {
    return `流程图连线不能超过 ${MAX_FLOW_EDGES} 条，请拆分模板`
  }

  const nodeMap = new Map<string, IApprovalFlowNode>()
  const approvalNodes: IApprovalFlowNode[] = []
  const nodeNames = new Set<string>()

  for (const node of graph.nodes) {
    if (!node || typeof node.id !== 'string' || !node.id.trim()) {
      return '流程图存在缺少 ID 的节点'
    }

    if (nodeMap.has(node.id)) {
      return `流程图节点 ID「${node.id}」重复`
    }

    if (node.type !== 'start' && node.type !== 'end' && node.type !== 'approval') {
      return `流程图节点「${node.id}」类型不正确`
    }

    if (!node.position
      || !Number.isFinite(node.position.x)
      || !Number.isFinite(node.position.y)) {
      return `流程图节点「${node.id}」缺少位置信息`
    }

    if (!node.data || typeof node.data.name !== 'string') {
      return `流程图节点「${node.id}」缺少名称`
    }

    nodeMap.set(node.id, node)

    if (node.type === 'approval') {
      approvalNodes.push(node)

      const name = node.data.name.trim()

      if (!name) {
        return '审批节点名称不能为空'
      }

      if (nodeNames.has(name)) {
        return `审批节点名称「${name}」重复`
      }

      nodeNames.add(name)
    }
  }

  const startNodes = graph.nodes.filter(node => node.type === 'start')
  const endNodes = graph.nodes.filter(node => node.type === 'end')

  if (startNodes.length !== 1) {
    return '流程图必须且只能有一个开始节点'
  }

  if (endNodes.length !== 1) {
    return '流程图必须且只能有一个结束节点'
  }

  if (approvalNodes.length === 0) {
    return '流程图至少需要一个审批节点'
  }

  const outgoing = new Map<string, string[]>()
  const incoming = new Map<string, string[]>()
  const edgeKeys = new Set<string>()

  for (const edge of graph.edges) {
    if (!edge || typeof edge.id !== 'string' || !edge.id.trim()) {
      return '流程图存在缺少 ID 的连线'
    }

    if (!nodeMap.has(edge.source) || !nodeMap.has(edge.target)) {
      return '流程图连线引用了不存在的节点'
    }

    if (edge.source === edge.target) {
      return '流程图不允许节点连接到自己'
    }

    const edgeKey = `${edge.source}->${edge.target}`

    if (edgeKeys.has(edgeKey)) {
      return '流程图存在重复连线'
    }

    edgeKeys.add(edgeKey)
    outgoing.set(edge.source, [
      ...outgoing.get(edge.source) ?? [],
      edge.target,
    ])
    incoming.set(edge.target, [
      ...incoming.get(edge.target) ?? [],
      edge.source,
    ])
  }

  const start = startNodes[0]!
  const end = endNodes[0]!

  if ((incoming.get(start.id)?.length ?? 0) > 0) {
    return '开始节点不能有入边'
  }

  if ((outgoing.get(start.id)?.length ?? 0) !== 1) {
    return '开始节点必须有且只有一条出边'
  }

  if ((outgoing.get(end.id)?.length ?? 0) > 0) {
    return '结束节点不能有出边'
  }

  if ((incoming.get(end.id)?.length ?? 0) !== 1) {
    return '结束节点必须有且只有一条入边'
  }

  for (const node of approvalNodes) {
    if ((incoming.get(node.id)?.length ?? 0) !== 1) {
      return `审批节点「${node.data.name}」必须有且只有一条入边`
    }

    if ((outgoing.get(node.id)?.length ?? 0) !== 1) {
      return `审批节点「${node.data.name}」必须有且只有一条出边`
    }
  }

  // 从开始节点沿唯一出边遍历：既能查环，也能查不可达节点
  const visited = new Set<string>()
  let currentId: string | undefined = start.id
  let steps = 0

  while (currentId && steps <= graph.nodes.length) {
    if (visited.has(currentId)) {
      return '流程图存在环，请检查连线'
    }

    visited.add(currentId)

    const node = nodeMap.get(currentId)!

    if (node.type === 'end') {
      break
    }

    const nextId: string | undefined = outgoing.get(currentId)?.[0]

    if (!nextId) {
      return `节点「${node.data.name || currentId}」没有后续连线`
    }

    currentId = nextId
    steps += 1
  }

  if (steps > graph.nodes.length) {
    return '流程图存在环，请检查连线'
  }

  if (!visited.has(end.id)) {
    return '流程图没有从开始节点走到结束节点'
  }

  for (const node of approvalNodes) {
    if (!visited.has(node.id)) {
      return `审批节点「${node.data.name}」不可达，请检查连线`
    }
  }

  for (const node of approvalNodes) {
    const name = node.data.name.trim()
    const approverType = node.data.approverType

    if (!approverType || !ApprovalApproverTypeEnum.values.includes(approverType)) {
      return `节点「${name}」的审批人类型不正确`
    }

    const isAutoResolved = approverType === ApprovalApproverTypeEnum.SELF_SELECT
      || approverType === ApprovalApproverTypeEnum.DEPT_LEADER

    if (!isAutoResolved && (node.data.approverValues?.length ?? 0) === 0) {
      return `节点「${name}」需要选择审批人`
    }

    if (node.data.multiMode && !ApprovalMultiModeEnum.values.includes(node.data.multiMode)) {
      return `节点「${name}」的多人审批模式不正确`
    }

    const conditionError = validateCondition(node.data.condition, name, options.formFields)

    if (conditionError) {
      return conditionError
    }
  }

  return null
}

/** 校验节点条件：字段、运算符、比较值三者必须完整且合法 */
function validateCondition(
  condition: IApprovalFlowNode['data']['condition'],
  nodeName: string,
  formFields?: Set<string>,
): string | null {
  if (!condition) {
    return null
  }

  if (!condition.field) {
    return `节点「${nodeName}」选择了条件但缺少字段`
  }

  if (formFields && !formFields.has(condition.field)) {
    return `节点「${nodeName}」的条件字段不在表单中`
  }

  if (!condition.operator || !ApprovalConditionOperatorEnum.values.includes(condition.operator)) {
    return `节点「${nodeName}」的条件运算符不正确`
  }

  const values = (Array.isArray(condition.value)
    ? condition.value
    : condition.value === undefined
      ? []
      : [condition.value])
    .filter(item => item !== undefined && item !== null && item !== '')

  if (values.length > MAX_CONDITION_VALUES) {
    return `节点「${nodeName}」的条件比较值不能超过 ${MAX_CONDITION_VALUES} 个`
  }

  if (condition.operator === ApprovalConditionOperatorEnum.IN
    || condition.operator === ApprovalConditionOperatorEnum.NOT_IN) {
    return values.length > 0
      ? null
      : `节点「${nodeName}」的「属于 / 不属于」条件需要填写比较值`
  }

  if (condition.operator === ApprovalConditionOperatorEnum.EMPTY
    || condition.operator === ApprovalConditionOperatorEnum.NOT_EMPTY) {
    return null
  }

  const value = values[0]

  if (value === undefined) {
    return `节点「${nodeName}」的条件需要填写比较值`
  }

  const numericOperators: string[] = [
    ApprovalConditionOperatorEnum.GT,
    ApprovalConditionOperatorEnum.GTE,
    ApprovalConditionOperatorEnum.LT,
    ApprovalConditionOperatorEnum.LTE,
  ]

  if (numericOperators.includes(condition.operator) && !Number.isFinite(Number(value))) {
    return `节点「${nodeName}」的条件比较值必须是数字`
  }

  return null
}

/**
 * 按线性顺序取出审批节点：用于阶段 A 的「图 → 节点表」归一化。
 *
 * 调用前应先通过 `validateApprovalFlowGraph`；这里仍做基本防护，避免脏图导致死循环。
 */
export function getLinearApprovalNodes(graph: IApprovalFlowGraph): IApprovalFlowNode[] {
  const nodeMap = new Map(graph.nodes.map(node => [node.id, node]))
  const outgoing = new Map<string, string>()

  for (const edge of graph.edges) {
    if (!outgoing.has(edge.source)) {
      outgoing.set(edge.source, edge.target)
    }
  }

  const start = graph.nodes.find(node => node.type === 'start')
  const result: IApprovalFlowNode[] = []
  const visited = new Set<string>()
  let currentId = start?.id

  while (currentId && !visited.has(currentId)) {
    visited.add(currentId)

    const node = nodeMap.get(currentId)

    if (!node || node.type === 'end') {
      break
    }

    if (node.type === 'approval') {
      result.push(node)
    }

    currentId = outgoing.get(currentId)
  }

  return result
}
