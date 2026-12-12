<script setup lang="ts">
/**
 * 流程图画布：Vue Flow 交互、节点增删、连线约束、撤销重做与自动布局。
 *
 * 父子数据通过 `change` 事件回传完整 `flowGraph`；阶段 A 只允许单链，
 * 因此连线约束比通用流程图更严格。
 */
import type { Connection, Edge, Node, VueFlowInstance } from '@xyflow/vue'
import type { IApprovalFlowGraph, IApprovalFlowNodeData, IApprovalFlowViewport } from '~shared/types'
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
  flowGraphSignature,
  nextApprovalPosition,
} from './flow-graph'
import ApprovalNode from './nodes/ApprovalNode.vue'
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
const flowInstance = ref<VueFlowInstance>()
const canUndo = ref(false)
const canRedo = ref(false)

const selectedNode = computed(() => nodes.value.find(node => node.id === selectedNodeId.value) ?? null)

interface FlowSnapshot {
  nodes: FlowNode[]
  edges: FlowEdge[]
}

const past = ref<FlowSnapshot[]>([])
const future = ref<FlowSnapshot[]>([])
/** 连续编辑同一节点时只记一次历史 */
let configHistoryPushed = false
let dragSnapshot: FlowSnapshot | null = null
let lastEmitted = ''
let syncing = false
let emitTimer: ReturnType<typeof setTimeout> | undefined

function cloneNodeData(data: IApprovalFlowNodeData): IApprovalFlowNodeData {
  const condition = data.condition
    ? {
        ...data.condition,
      }
    : null

  if (condition && Array.isArray(condition.value)) {
    condition.value = [...condition.value]
  }

  const approverValues = data.approverValues ?? []

  return {
    ...data,
    approverValues: [...approverValues],
    condition,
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
      type: node.type === 'start' || node.type === 'end'
        ? node.type
        : 'approval',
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
            data: edge.data as IApprovalFlowGraph['edges'][number]['data'],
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

/** 阶段 A 连线约束：单入单出、开始只出、结束只入、禁止自环与成环 */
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

  if (edges.value.some(edge => edge.source === source || edge.target === target)) {
    return false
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
  configHistoryPushed = false
}

function onPaneClick() {
  selectedNodeId.value = undefined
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

/** 在链路末尾插入审批节点：自动接到结束节点之前 */
function addApprovalNode() {
  pushHistory()

  const count = nodes.value.filter(node => node.type === 'approval').length
  const id = generateId()
  const node: FlowNode = {
    id,
    type: 'approval',
    position: nextApprovalPosition(buildGraph()),
    data: createApprovalNodeData(count + 1),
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
  configHistoryPushed = false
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

function removeSelected() {
  const id = selectedNodeId.value
  const node = nodes.value.find(item => item.id === id)

  if (!node || node.type !== 'approval') {
    return
  }

  pushHistory()

  const incoming = edges.value.find(edge => edge.target === node.id)
  const outgoing = edges.value.find(edge => edge.source === node.id)
  const nextEdges = edges.value.filter(edge => edge.source !== node.id && edge.target !== node.id)

  if (incoming && outgoing) {
    nextEdges.push({
      id: `${incoming.source}->${outgoing.target}`,
      source: incoming.source,
      target: outgoing.target,
    })
  }

  nodes.value = nodes.value.filter(item => item.id !== node.id)
  edges.value = nextEdges
  selectedNodeId.value = undefined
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
    removeSelected()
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
      <ApprovalFlowPalette @add="addApprovalNode" />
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
          <template #node-approval="{ data, selected }">
            <ApprovalNode :data="data" :selected="selected" />
          </template>
          <template #node-end="{ data }">
            <EndNode :data="data" />
          </template>
        </VueFlow>
      </div>
      <ApprovalFlowConfigPanel
        :node="selectedNode"
        :user-options="userOptions"
        :role-options="roleOptions"
        :condition-field-options="conditionFieldOptions"
        @update="patchSelected"
        @remove="removeSelected"
      />
    </div>
  </div>
</template>
