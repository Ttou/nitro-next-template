<script setup lang="ts">
/**
 * 流程图画布：Vue Flow 交互、节点增删、连线约束、撤销重做与自动布局。
 *
 * 父子数据通过 `change` 事件回传完整 `flowGraph`；画布只做结构编辑，
 * 条件是否完整、默认边是否唯一等规则由保存校验统一拦截。
 */
import type { Connection, Edge, Node, VueFlowInstance } from '@xyflow/vue'
import type { IApprovalFlowEdgeData, IApprovalFlowGraph, IApprovalFlowNodeData, IApprovalFlowNodeType, IApprovalFlowViewport } from '~shared/types'
import type { ConditionFieldOption, SelectOption } from '../approval-template.shared'
import { addEdge, Background, Controls, MiniMap, VueFlow } from '@xyflow/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { generateId } from '~shared/utils'
import ApprovalFlowConfigPanel from './ApprovalFlowConfigPanel.vue'
import ApprovalFlowPalette from './ApprovalFlowPalette.vue'
import ApprovalFlowToolbar from './ApprovalFlowToolbar.vue'
import {
  autoLayoutFlowGraph,
  createApprovalNodeData,
  createCcNodeData,
  flowGraphSignature,
  nextApprovalPosition,
} from './flow-graph'
import ApprovalNode from './nodes/ApprovalNode.vue'
import CcNode from './nodes/CcNode.vue'
import EndNode from './nodes/EndNode.vue'
import StartNode from './nodes/StartNode.vue'
import '@xyflow/vue/base.css'
import './flow-theme.css'

const props = defineProps<{
  graph: IApprovalFlowGraph
  userOptions: SelectOption[]
  roleOptions: SelectOption[]
  conditionFieldOptions: ConditionFieldOption[]
}>()

const emit = defineEmits<{
  change: [graph: IApprovalFlowGraph]
}>()

type FlowNode = Node<IApprovalFlowNodeData>
type FlowEdge = Edge

/** 默认贝塞尔连线改为折线，长链路更易读 */
const DEFAULT_EDGE_OPTIONS = {
  type: 'smoothstep',
}
const MAX_HISTORY = 50

const nodes = ref<FlowNode[]>([])
const edges = ref<FlowEdge[]>([])
const viewport = ref<IApprovalFlowViewport>()
const selectedNodeId = ref<string>()
const selectedEdgeId = ref<string>()
const flowInstance = ref<VueFlowInstance>()
const canUndo = ref(false)
const canRedo = ref(false)

const selectedNode = computed(() => nodes.value.find(node => node.id === selectedNodeId.value) ?? null)
const selectedEdge = computed(() => edges.value.find(edge => edge.id === selectedEdgeId.value) ?? null)

/** 出边多于一条的节点：卡片上显示「分支」角标 */
const branchNodeIds = computed(() => {
  const counter = new Map<string, number>()

  for (const edge of edges.value) {
    counter.set(edge.source, (counter.get(edge.source) ?? 0) + 1)
  }

  return new Set([...counter]
    .filter(([, count]) => count > 1)
    .map(([id]) => id))
})

const edgeDescription = computed(() => {
  const edge = selectedEdge.value

  if (!edge) {
    return ''
  }

  const sourceName = nodes.value.find(node => node.id === edge.source)?.data.name || edge.source
  const targetName = nodes.value.find(node => node.id === edge.target)?.data.name || edge.target

  return `${sourceName} → ${targetName}`
})

interface FlowSnapshot {
  nodes: FlowNode[]
  edges: FlowEdge[]
}

const past = ref<FlowSnapshot[]>([])
const future = ref<FlowSnapshot[]>([])
/** 连续编辑同一节点 / 连线时只记一次历史 */
let configHistoryPushed = false
let dragSnapshot: FlowSnapshot | null = null
let lastEmitted = ''
let syncing = false
let emitTimer: ReturnType<typeof setTimeout> | undefined

function cloneNodeData(data: IApprovalFlowNodeData): IApprovalFlowNodeData {
  return {
    ...data,
    approverValues: [
      ...(data.approverValues ?? []),
    ],
    ccUserIds: [
      ...(data.ccUserIds ?? []),
    ],
  }
}

function cloneNodes(): FlowNode[] {
  return nodes.value.map(node => ({
    ...node,
    position: {
      x: node.position.x,
      y: node.position.y,
    },
    data: cloneNodeData(node.data),
  }))
}

function cloneEdges(): FlowEdge[] {
  return edges.value.map(edge => ({
    ...edge,
    ...(edge.data
      ? {
          data: {
            ...edge.data,
          },
        }
      : {}),
  }))
}

function buildGraph(): IApprovalFlowGraph {
  return {
    version: 1,
    nodes: nodes.value.map(node => ({
      id: node.id,
      type: (node.type ?? 'approval') as IApprovalFlowNodeType,
      position: {
        x: node.position.x,
        y: node.position.y,
      },
      data: cloneNodeData(node.data),
    })),
    edges: edges.value.map(edge => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      ...(edge.data
        ? {
            data: edge.data as IApprovalFlowEdgeData,
          }
        : {}),
    })),
    viewport: viewport.value,
  }
}

/** 回传图数据：签名未变化时不触发父组件更新，视口变化用 force 强制同步 */
function emitGraph(force = false) {
  const graph = buildGraph()
  const signature = flowGraphSignature(graph)

  if (!force && signature === lastEmitted) {
    return
  }

  lastEmitted = signature
  emit('change', graph)
}

function scheduleEmit() {
  if (syncing) {
    return
  }

  clearTimeout(emitTimer)
  emitTimer = setTimeout(emitGraph, 120)
}

function loadGraph(graph: IApprovalFlowGraph) {
  syncing = true
  nodes.value = graph.nodes.map(node => ({
    id: node.id,
    type: node.type,
    position: {
      x: node.position.x,
      y: node.position.y,
    },
    data: cloneNodeData(node.data),
  }))
  edges.value = graph.edges.map(edge => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    ...(edge.data
      ? {
          data: {
            ...edge.data,
          },
        }
      : {}),
  }))
  viewport.value = graph.viewport
  selectedNodeId.value = undefined
  selectedEdgeId.value = undefined
  lastEmitted = flowGraphSignature(graph)

  void nextTick(() => {
    syncing = false

    if (viewport.value) {
      flowInstance.value?.setViewport(viewport.value)
    }
  })
}

watch(() => props.graph, (graph) => {
  if (flowGraphSignature(graph) === lastEmitted) {
    return
  }

  loadGraph(graph)
}, {
  deep: true,
  immediate: true,
})

watch([nodes, edges], scheduleEmit, {
  deep: true,
})

function syncHistoryFlags() {
  canUndo.value = past.value.length > 0
  canRedo.value = future.value.length > 0
}

function pushSnapshot(snapshot: FlowSnapshot) {
  past.value.push(snapshot)

  if (past.value.length > MAX_HISTORY) {
    past.value.shift()
  }

  future.value = []
  syncHistoryFlags()
}

function pushHistory() {
  pushSnapshot({
    nodes: cloneNodes(),
    edges: cloneEdges(),
  })
}

function applySnapshot(snapshot: FlowSnapshot) {
  syncing = true
  nodes.value = snapshot.nodes.map(node => ({
    ...node,
    position: {
      x: node.position.x,
      y: node.position.y,
    },
    data: cloneNodeData(node.data),
  }))
  edges.value = snapshot.edges.map(edge => ({
    ...edge,
    ...(edge.data
      ? {
          data: {
            ...edge.data,
          },
        }
      : {}),
  }))
  selectedNodeId.value = undefined
  selectedEdgeId.value = undefined

  void nextTick(() => {
    syncing = false
    emitGraph()
  })
}

function undo() {
  const snapshot = past.value.pop()

  if (!snapshot) {
    return
  }

  future.value.push({
    nodes: cloneNodes(),
    edges: cloneEdges(),
  })
  applySnapshot(snapshot)
  syncHistoryFlags()
}

function redo() {
  const snapshot = future.value.pop()

  if (!snapshot) {
    return
  }

  past.value.push({
    nodes: cloneNodes(),
    edges: cloneEdges(),
  })
  applySnapshot(snapshot)
  syncHistoryFlags()
}

/** 判断从 from 是否能沿出边走到 to：用于阻止成环 */
function canReach(from: string, to: string): boolean {
  if (from === to) {
    return true
  }

  const visited = new Set<string>()
  const queue = [
    from,
  ]

  while (queue.length > 0) {
    const current = queue.shift()!

    if (current === to) {
      return true
    }

    if (visited.has(current)) {
      continue
    }

    visited.add(current)

    for (const edge of edges.value) {
      if (edge.source === current && !visited.has(edge.target)) {
        queue.push(edge.target)
      }
    }
  }

  return false
}

/** 连线约束：开始只出、结束只入、禁止自环与成环；入边数量不限制（合并节点） */
function isValidConnection(connection: Edge | Connection) {
  const { source, target } = connection

  if (!source || !target || source === target) {
    return false
  }

  const sourceNode = nodes.value.find(node => node.id === source)
  const targetNode = nodes.value.find(node => node.id === target)

  if (!sourceNode || !targetNode) {
    return false
  }

  if (sourceNode.type === 'end' || targetNode.type === 'start') {
    return false
  }

  // Vue Flow 初始化已有边时也会走校验：原样存在的边必须放行，否则会被当成非法连接清空
  if (edges.value.some(edge => edge.source === source && edge.target === target)) {
    return true
  }

  return !canReach(target, source)
}

function onConnect(connection: Connection) {
  if (!isValidConnection(connection)) {
    return
  }

  edges.value = addEdge(connection, edges.value)
}

function onNodeClick(event: { node: FlowNode }) {
  selectedNodeId.value = event.node.id
  selectedEdgeId.value = undefined
  configHistoryPushed = false
}

function onEdgeClick(event: { edge: FlowEdge }) {
  selectedEdgeId.value = event.edge.id
  selectedNodeId.value = undefined
  configHistoryPushed = false
}

function onPaneClick() {
  selectedNodeId.value = undefined
  selectedEdgeId.value = undefined
  configHistoryPushed = false
}

function onNodeDragStart() {
  dragSnapshot = {
    nodes: cloneNodes(),
    edges: cloneEdges(),
  }
}

function onNodeDragStop() {
  if (!dragSnapshot) {
    return
  }

  pushSnapshot(dragSnapshot)
  dragSnapshot = null
}

function onInit(instance: VueFlowInstance) {
  flowInstance.value = instance

  if (viewport.value) {
    instance.setViewport(viewport.value)
  }
}

function onMoveEnd() {
  const nextViewport = flowInstance.value?.getViewport()

  if (nextViewport) {
    viewport.value = {
      x: nextViewport.x,
      y: nextViewport.y,
      zoom: nextViewport.zoom,
    }
    emitGraph(true)
  }
}

/** 在结束节点之前插入一个业务节点，并自动接好前后连线 */
function addNode(type: 'approval' | 'cc') {
  pushHistory()

  const count = nodes.value.filter(node => node.type === type).length
  const id = generateId()
  const node: FlowNode = {
    id,
    type,
    position: nextApprovalPosition(buildGraph()),
    data: type === 'approval'
      ? createApprovalNodeData(count + 1)
      : createCcNodeData(),
  }
  const end = nodes.value.find(item => item.type === 'end')
  const endEdge = end
    ? edges.value.find(edge => edge.target === end.id)
    : undefined
  const sourceId = endEdge?.source ?? nodes.value.find(item => item.type === 'start')?.id
  const nextEdges = endEdge
    ? edges.value.filter(edge => edge.id !== endEdge.id)
    : [
        ...edges.value,
      ]

  if (sourceId) {
    nextEdges.push({
      id: `${sourceId}->${id}`,
      source: sourceId,
      target: id,
    })
  }

  if (end) {
    nextEdges.push({
      id: `${id}->${end.id}`,
      source: id,
      target: end.id,
    })
  }

  nodes.value = [
    ...nodes.value,
    node,
  ]
  edges.value = nextEdges
  selectedNodeId.value = id
  selectedEdgeId.value = undefined
  configHistoryPushed = false
}

function addApprovalNode() {
  addNode('approval')
}

function addCcNode() {
  addNode('cc')
}

function patchSelected(patch: Partial<IApprovalFlowNodeData>) {
  const id = selectedNodeId.value

  if (!id) {
    return
  }

  if (!configHistoryPushed) {
    pushHistory()
    configHistoryPushed = true
  }

  nodes.value = nodes.value.map(node => node.id === id
    ? {
        ...node,
        data: {
          ...node.data,
          ...patch,
        },
      }
    : node)
}

function patchSelectedEdge(patch: Partial<IApprovalFlowEdgeData>) {
  const id = selectedEdgeId.value

  if (!id) {
    return
  }

  if (!configHistoryPushed) {
    pushHistory()
    configHistoryPushed = true
  }

  edges.value = edges.value.map(edge => edge.id === id
    ? {
        ...edge,
        data: {
          ...edge.data,
          ...patch,
        },
      }
    : edge)
}

function removeSelected() {
  const id = selectedNodeId.value
  const node = nodes.value.find(item => item.id === id)

  if (!node || (node.type !== 'approval' && node.type !== 'cc')) {
    return
  }

  pushHistory()

  const incoming = edges.value.filter(edge => edge.target === node.id)
  const outgoing = edges.value.filter(edge => edge.source === node.id)
  const nextEdges = edges.value.filter(edge => edge.source !== node.id && edge.target !== node.id)

  // 单入单出时保持链路连通；分支 / 合并节点删除后由用户重新连线
  if (incoming.length === 1 && outgoing.length === 1) {
    nextEdges.push({
      id: `${incoming[0]!.source}->${outgoing[0]!.target}`,
      source: incoming[0]!.source,
      target: outgoing[0]!.target,
    })
  }

  nodes.value = nodes.value.filter(item => item.id !== node.id)
  edges.value = nextEdges
  selectedNodeId.value = undefined
  configHistoryPushed = false
}

function removeSelectedEdge() {
  const id = selectedEdgeId.value

  if (!id) {
    return
  }

  pushHistory()
  edges.value = edges.value.filter(edge => edge.id !== id)
  selectedEdgeId.value = undefined
  configHistoryPushed = false
}

function layout() {
  pushHistory()
  const laid = autoLayoutFlowGraph(buildGraph())

  nodes.value = laid.nodes.map(node => ({
    id: node.id,
    type: node.type,
    position: {
      x: node.position.x,
      y: node.position.y,
    },
    data: cloneNodeData(node.data),
  }))
  void nextTick(() => {
    void flowInstance.value?.fitView({
      padding: 0.2,
    })
  })
}

function fitView() {
  void flowInstance.value?.fitView({
    padding: 0.2,
  })
}

function zoomIn() {
  void flowInstance.value?.zoomIn()
}

function zoomOut() {
  void flowInstance.value?.zoomOut()
}

function onKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null

  if (target
    && (target.tagName === 'INPUT'
      || target.tagName === 'TEXTAREA'
      || target.tagName === 'SELECT'
      || target.isContentEditable)) {
    return
  }

  const modifier = event.metaKey || event.ctrlKey

  if (modifier && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    event.shiftKey
      ? redo()
      : undo()

    return
  }

  if (!modifier && (event.key === 'Delete' || event.key === 'Backspace')) {
    event.preventDefault()
    selectedEdgeId.value
      ? removeSelectedEdge()
      : removeSelected()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  clearTimeout(emitTimer)
})

defineExpose({
  /** 保存 / 切换视图前同步最新图数据 */
  flush(): IApprovalFlowGraph {
    clearTimeout(emitTimer)
    emitGraph()
    return buildGraph()
  },
})
</script>

<template>
  <div class="flow-canvas">
    <ApprovalFlowToolbar
      :can-undo="canUndo"
      :can-redo="canRedo"
      @undo="undo"
      @redo="redo"
      @layout="layout"
      @fit="fitView"
      @zoom-in="zoomIn"
      @zoom-out="zoomOut"
    />
    <div class="flow-canvas__body">
      <ApprovalFlowPalette @add-approval="addApprovalNode" @add-cc="addCcNode" />
      <div class="flow-canvas__stage">
        <VueFlow
          v-model:nodes="nodes"
          v-model:edges="edges"
          :default-edge-options="DEFAULT_EDGE_OPTIONS"
          :is-valid-connection="isValidConnection"
          :delete-key-code="null"
          :min-zoom="0.3"
          :max-zoom="1.5"
          fit-view
          @init="onInit"
          @connect="onConnect"
          @node-click="onNodeClick"
          @edge-click="onEdgeClick"
          @pane-click="onPaneClick"
          @node-drag-start="onNodeDragStart"
          @node-drag-stop="onNodeDragStop"
          @move-end="onMoveEnd"
        >
          <Background :gap="16" />
          <Controls />
          <MiniMap />
          <template #node-start="{ data }">
            <StartNode :data="data" />
          </template>
          <template #node-approval="{ id, data, selected }">
            <ApprovalNode :data="data" :selected="selected" :branch="branchNodeIds.has(id)" />
          </template>
          <template #node-cc="{ id, data, selected }">
            <CcNode :data="data" :selected="selected" :branch="branchNodeIds.has(id)" />
          </template>
          <template #node-end="{ data }">
            <EndNode :data="data" />
          </template>
        </VueFlow>
      </div>
      <ApprovalFlowConfigPanel
        :node="selectedNode"
        :edge="selectedEdge"
        :edge-description="edgeDescription"
        :user-options="userOptions"
        :role-options="roleOptions"
        :condition-field-options="conditionFieldOptions"
        @update="patchSelected"
        @update-edge="patchSelectedEdge"
        @remove="removeSelected"
        @remove-edge="removeSelectedEdge"
      />
    </div>
  </div>
</template>
