# 审批流程设计器方案（基于 `@xyflow/vue`）

> **目标读者**：负责审批模块前端 / 后端 / 工作流改造的同学。
>
> **版本核对**（`@xyflow/vue@2.1.0`）：
> - peer 要求 `vue ^3.5.27`（项目 `3.5.46` ✓）、`@vue/reactivity ^3.5.27`（实际 `3.5.46` ✓）；
> - 包为 ESM-only（项目 Vite 构建 ✓），`engines` 要求 Node 20+（项目 Node 24 ✓）；
> - 导出 `@xyflow/vue/base.css`、`style.css`、`xy-theme.css` 三个样式入口；
> - 本项目 Web 端是 SPA（`web/main.ts` 使用 `createApp`），设计器无需额外 SSR 兼容层。
>
> **结论先行**：分两阶段落地。第一阶段用 Vue Flow 做「可视化线性设计器」，画布只负责编辑体验，
> 保存时由服务端归一化回现有的 `nodes`（`nodeOrder + condition`），**不改工作流语义**；
> 第二阶段再引入「边条件 + 分支执行」，扩展实例快照与工作流推进逻辑。这样能先拿到可视化收益，
> 同时把运行时风险隔离在第二阶段。

## 1. 背景与目标

当前审批模板的节点配置是一张表格：节点顺序、审批人类型、审批人、多人模式、是否允许转交、节点条件。
交互上存在三个问题：

- 顺序靠「上移 / 下移」维护，节点一多就很难看出整体链路；
- 条件挂在节点上，表达不了「不同条件走不同分支」；
- 无法表达开始 / 结束 / 抄送等非审批节点，模板与真实流程的对应关系不直观。

本方案希望用 `@xyflow/vue`（Vue Flow）实现一个流程设计器：

- 画布上拖拽、连线、缩放、框选，节点位置可保存；
- 节点配置复用现有审批人 / 多人模式 / 转交 / 条件能力；
- 第一阶段保持服务端与工作流语义不变，仅新增可视化编辑层；
- 第二阶段支持条件分支与抄送 / 结束节点，运行时按图执行。

## 2. 现状评估

### 2.1 可直接复用的能力

| 现有能力 | 位置 | 设计器中的复用方式 |
| --- | --- | --- |
| 模板节点模型 | `db/entities/sys-approval-template-node.entity.ts` | 画布节点的 `data` 字段一一对应 |
| 审批人解析 | `server/apis/approval/approver.service.ts` | 节点配置面板沿用现有候选接口 |
| 节点条件 | `shared/types/approval.ts` 的 `IApprovalNodeCondition` | 第一阶段挂在节点上，第二阶段下沉到边 |
| 表单字段候选 | 设计器产出 `formSchema` + `flattenApprovalRules` | 条件字段下拉与现有节点表格一致 |
| 模板保存 / 版本 | `server/apis/approval/template/template.service.ts` | 保存时统一走图校验 + 归一化 |
| 工作流推进 | `server/apis/approval/approval.workflow.ts` + `instance.service.applyDecision` | 第一阶段不变；第二阶段改为按图选下一节点 |

### 2.2 不能直接复用的部分

- 运行时只认 `templateSnapshot.nodes` 的线性 `nodeOrder`，没有边、分支、合并的概念；
- `currentNodeOrder` 与任务 `nodeOrder` 是实例进度的唯一标识；
- 节点条件只在提交时过滤一次，运行中不会重新求值；
- 没有开始 / 结束 / 抄送节点类型。

因此，**“画布能连分支”不等于“审批会走分支”**。方案必须明确区分「编辑态图」与「运行态线性节点」，
避免出现画布看起来分叉、实际仍按顺序执行的理解偏差。

## 3. 范围与阶段

### 3.1 阶段 A：可视化线性设计器（推荐先做）

- 画布支持开始 → 审批节点（可多个）→ 结束，仅允许单入单出；
- 节点位置、连线保存到模板；
- 节点配置面板复用现有字段（审批人类型、审批人、多人模式、允许转交、节点条件）；
- 保存时前端提交 `flowGraph`，服务端校验后归一化成现有 `nodes` 后入库；
- 旧模板自动生成线性图回显，编辑保存后写入 `flow_graph`；
- 工作流、实例快照、任务表、统计逻辑**完全不变**。

阶段 A 的收益是交互升级，风险可控；缺点是还不能表达真正的分支。

### 3.2 阶段 B：分支执行

- 条件从节点下沉到边，支持「多个条件出边 + 一个默认出边」；
- 新增抄送节点、结束节点；可选自动节点；
- 实例快照冻结图（节点 + 边 + 条件）；
- 工作流从「按 nodeOrder 递增」改为「按图选下一节点」；
- 实例进度从 `currentNodeOrder` 兼容迁移到 `currentNodeId`；
- 暂不支持流程级并行拆分（会签仍在节点内用 `multiMode` 表达），合并采用「任一入边到达即继续」。

### 3.3 明确不做

- 自由脚本 / 表达式引擎（条件仍用现有字段 + 运算符）；
- 流程级并行网关（AND-split / AND-join）；
- 跨模板子流程调用；
- 运行中修改流程图（仍以提交时快照为准）。

## 4. 技术选型

### 4.1 为什么选 Vue Flow

| 方案 | 优点 | 问题 |
| --- | --- | --- |
| 继续用节点表格 | 零成本、稳定 | 顺序与分支不可视，节点多时难维护 |
| 自研 SVG 画布 | 完全可控 | 拖拽、缩放、连线命中、键盘、性能都要自己写 |
| Vue Flow | 开箱即用的画布交互、自定义节点、MiniMap / Controls、TypeScript | 新增约 1.6MB 未压缩依赖，需要按需加载与样式适配 |

Vue Flow 的自定义节点就是 Vue 组件，和现有 Element Plus 表单体系容易融合；`nodeTypes` / `#node-<type>`
插槽可以直接把审批节点渲染成业务卡片。

### 4.2 依赖与版本

```bash
pnpm add @xyflow/vue@2.1.0
pnpm add -D @dagrejs/dagre
```

- `@vue/reactivity` 作为 peer 依赖，建议显式加到 `package.json` 并锁定 `3.5.46`，避免 pnpm 严格 peer 校验告警；
- `@dagrejs/dagre` 只用于「自动布局」，不参与运行时；
- 不引入 `@vue-flow/*` 旧包，避免和 `@xyflow/vue` 混用。

### 4.3 样式入口

- 优先只引入 `@xyflow/vue/base.css`（布局必需），节点与边样式全部自定义；
- 需要快速验证时可用 `@xyflow/vue/style.css`；
- 不直接使用 `xy-theme.css` 的默认配色，节点颜色统一走 Element Plus CSS 变量，自动适配亮 / 暗色；
- 画布容器必须有明确高度（例如 600px），Vue Flow 依赖容器尺寸计算视口。

## 5. 总体架构

```text
┌────────────────────────────── Web ──────────────────────────────┐
│ ApprovalTemplateDrawer                                          │
│  └─ ApprovalTemplateFlowPane（新增，替代节点表格标签）           │
│      ├─ ApprovalFlowToolbar（撤销/重做、自动布局、适应画布）      │
│      ├─ ApprovalFlowPalette（审批 / 抄送 / 结束节点）             │
│      ├─ ApprovalFlowCanvas（VueFlow + Background/Controls/MiniMap）│
│      │   ├─ #node-start / #node-end                             │
│      │   ├─ #node-approval（业务卡片）                           │
│      │   └─ #node-cc                                            │
│      ├─ ApprovalFlowConfigPanel（选中节点 / 边的配置）            │
│      └─ useFlowHistory（快照式撤销重做）                          │
│                                                                  │
│ 保存：flowGraph + 现有 nodes（阶段 A 由服务端归一化）              │
└──────────────────────────────────────────────────────────────────┘
                              │
┌──────────────────────────── Server ─────────────────────────────┐
│ ApprovalTemplateService                                          │
│  ├─ FlowGraphValidator：结构 / 可达性 / 条件 / 审批人完整性        │
│  ├─ FlowGraphNormalizer：图 → 线性 nodes（阶段 A）                │
│  └─ 持久化 flow_graph + nodes                                    │
│                                                                  │
│ 阶段 B：ApprovalInstanceService.applyDecision 改为按图选下一节点   │
│         approval.workflow.ts 的循环与步骤名保持确定性             │
└──────────────────────────────────────────────────────────────────┘
```

## 6. 数据模型

### 6.1 图结构

```ts
/** 模板流程图，随模板保存；version 用于后续结构升级 */
export interface IApprovalFlowGraph {
  version: 1
  nodes: IApprovalFlowNode[]
  edges: IApprovalFlowEdge[]
  /** 画布视口，仅用于回显，不参与脏检查 */
  viewport?: {
    x: number
    y: number
    zoom: number
  }
}

export type ApprovalFlowNodeType = 'start' | 'approval' | 'cc' | 'end'

export interface IApprovalFlowNode {
  /** 稳定 ID：保存后不随节点位置或顺序变化 */
  id: string
  type: ApprovalFlowNodeType
  position: { x: number, y: number }
  data: IApprovalFlowNodeData
}

export interface IApprovalFlowNodeData {
  /** 节点名称，审批节点内唯一 */
  name: string
  /** 审批节点配置，与现有 NodeRow 对齐 */
  approverType?: 'USER' | 'ROLE' | 'SELF_SELECT' | 'DEPT_LEADER'
  approverValues?: string[]
  multiMode?: 'ANY' | 'ALL'
  allowTransfer?: boolean
  /** 阶段 A：节点条件仍挂在节点上 */
  condition?: IApprovalNodeCondition | null
  /** 抄送节点：知会用户 */
  ccUserIds?: string[]
}

export interface IApprovalFlowEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string | null
  targetHandle?: string | null
  data?: {
    /** 同源多条出边的匹配顺序，数字小的先匹配 */
    priority?: number
    /** 阶段 B：边条件；为空表示默认边 */
    condition?: IApprovalNodeCondition | null
  }
}
```

### 6.2 与现有 `nodes` 的映射

| 图元素 | 现有字段 | 说明 |
| --- | --- | --- |
| `start` 节点 | 无 | 仅编辑态，保存时不入库 |
| `end` 节点 | 无 | 仅编辑态，保存时不入库 |
| `approval` 节点 | `node_order` | 从 `start` 沿唯一出边遍历得到顺序 |
| `approval` 节点 `data` | `node_name / approver_type / approver_values / multi_mode / allow_transfer / condition` | 字段一一对应 |
| `edge`（阶段 A） | 无 | 只表达顺序，不入库 |
| `edge.data.condition`（阶段 B） | 阶段 B 新增快照字段 | 第一阶段不使用 |

**阶段 A 归一化规则**：

1. 从 `start` 出发，每条节点最多一个出边、一个入边；
2. 深度优先得到节点顺序，`nodeOrder` 从 1 递增；
3. 忽略 `start` / `end` / `cc`（阶段 A 不开放 cc 节点）；
4. 生成与现有 `nodes` 完全一致的结构，工作流无感知。

**阶段 B 归一化规则**：

- 保留 `flowGraph` 到模板与实例快照；
- 运行时不生成线性 `nodes`，直接按图执行；
- 旧实例快照没有 `flowGraph` 时仍走线性逻辑，保证在途单据不受影响。

### 6.3 存储

阶段 A 新增模板列：

```sql
alter table `sys_approval_template`
  add column `flow_graph` json null after `form_schema`;
```

- `sys_approval_template.flow_graph`：编辑态图，允许为空（旧模板）；
- `sys_approval_template.version`：图结构变化时继续 +1，沿用现有重提版本校验；
- 阶段 B 在 `IApprovalTemplateSnapshot` 增加可选 `flowGraph`，提交时冻结。

`flow_graph` 不做独立表：图总是随模板整体读写，拆表只会增加事务与迁移成本。

## 7. 前端设计

### 7.1 组件与文件

```text
web/views/biz/approval/components/template/
├── ApprovalTemplateFlowPane.vue          # 画布标签页，聚合工具栏 / 画布 / 配置面板
├── ApprovalTemplateNodePane.vue          # 保留：表格视图（可切换 / 无障碍兜底）
└── flow/
    ├── ApprovalFlowCanvas.vue            # VueFlow 容器与插槽
    ├── ApprovalFlowPalette.vue           # 左侧节点面板
    ├── ApprovalFlowToolbar.vue           # 撤销 / 重做 / 自动布局 / 适应画布
    ├── ApprovalFlowConfigPanel.vue       # 右侧节点 / 边配置
    ├── nodes/ApprovalNode.vue
    ├── nodes/StartNode.vue
    ├── nodes/EndNode.vue
    ├── nodes/CcNode.vue
    ├── flow-graph.ts                     # 类型、图 ↔ 线性节点、校验、自动布局
    ├── useFlowHistory.ts                 # 快照式撤销重做
    └── flow-theme.css                    # 节点 / 边 / 暗色适配
```

模板抽屉只增加一个「流程设计」标签，默认仍展示现有节点表格；用户可切换到画布，避免一次性改变
所有人的使用习惯，也方便出问题时回退。

### 7.2 Vue Flow 接入

```vue
<script setup lang="ts">
import type { Edge, Node } from '@xyflow/vue'
import { addEdge, Background, Controls, MiniMap, VueFlow } from '@xyflow/vue'
import '@xyflow/vue/base.css'

const nodes = defineModel<Node[]>('nodes', { required: true })
const edges = defineModel<Edge[]>('edges', { required: true })

function onConnect(connection: Parameters<typeof addEdge>[0]) {
  edges.value = addEdge(connection, edges.value)
}
</script>

<template>
  <VueFlow
    v-model:nodes="nodes"
    v-model:edges="edges"
    :min-zoom="0.3"
    :max-zoom="1.5"
    fit-view
    @connect="onConnect"
  >
    <Background :gap="16" />
    <Controls />
    <MiniMap />
    <template #node-start="{ data }">
      <StartNode :data="data" />
    </template>
    <template #node-approval="{ id, data, selected }">
      <ApprovalNode :id="id" :data="data" :selected="selected" />
    </template>
    <template #node-end="{ data }">
      <EndNode :data="data" />
    </template>
  </VueFlow>
</template>
```

要点：

- 用 `v-model:nodes` / `v-model:edges` 受控同步，节点拖动后的位置直接回到业务 ref；
- 自定义节点优先用 `#node-<type>` 插槽，避免维护 `markRaw` 组件映射；
- 画布初始视口用 `fitViewOnInit`，保存时通过 `useVueFlow().getViewport()` 读取；
- 画布放在 `el-tab-pane` 内并加 `lazy`，未进入标签页时不挂载，降低首屏开销；
- Vue Flow 与样式文件一起动态加载：

```ts
const ApprovalFlowCanvas = defineAsyncComponent(() =>
  import('./flow/ApprovalFlowCanvas.vue'))
```

### 7.3 节点与边交互

**左侧 Palette**

- 审批节点、抄送节点（阶段 B）、结束节点；
- 点击或拖拽添加到画布中心，自动分配 `id`（`crypto.randomUUID()`）与默认名称。

**审批节点卡片**

- 标题：节点名称；
- 副标题：审批人类型 + 审批人摘要（`3 人 · 或签`）；
- 右上角：允许转交标记；
- 条件角标：有节点条件时显示条件摘要；
- 选中态：边框高亮；
- 阶段 B：出边数量 > 1 时显示「分支节点」标记。

**右侧配置面板**

- 未选中：显示画布统计（节点数 / 分支数）与使用提示；
- 选中审批节点：名称、审批人类型、审批人、多人模式、允许转交、节点条件（阶段 A）；
- 阶段 B 选中边：条件字段、运算符、比较值、优先级、是否默认边；
- 配置修改走 `updateNodeData(id, patch)`，统一进入历史记录。

**连线规则**

- `start` 只能出、`end` 只能入；
- 阶段 A：审批节点单入单出，禁止自环、重复边、成环；
- 阶段 B：审批节点允许多出边；出边必须「条件 + 至多一条默认边」；
- 用 `isValidConnection` 在拖线时就拦截明显非法连接，保存时再做一次全图校验。

### 7.4 工具栏与历史

- 撤销 / 重做：只记录 `{ nodes, edges }` 快照，最多 50 步；拖动结束、增删节点、改配置、连线时入栈，
  拖动过程中不入栈；
- 自动布局：`@dagrejs/dagre` 做从左到右分层布局，节点尺寸按卡片估算，布局后 `fitView`；
- 适应画布、放大、缩小：直接调 `useVueFlow()` 的 `fitView / zoomIn / zoomOut`；
- 键盘：Delete 删除选中、Ctrl/Cmd+Z 撤销、Ctrl/Cmd+Shift+Z 重做、Ctrl/Cmd+S 保存（复用抽屉保存）；
- 删除保护：`start` / `end` 不可删除；审批节点删除时一并删除关联边。

### 7.5 草稿恢复与脏检查

- 抽屉打开时：优先读模板 `flowGraph`；为空则用现有 `nodes` 生成线性图并自动布局；
- 脏检查签名纳入 `flowGraph.nodes / edges`，**不纳入 viewport**，避免拖动画布就提示未保存；
- 保存成功后写回 `initialSignature`，与现有抽屉逻辑一致；
- 可选：`localStorage` 暂存未保存图（按模板 ID + 用户），关闭抽屉后下次恢复；首期可不做。

## 8. 后端设计

### 8.1 DTO 与接口

`CreateApprovalTemplateReqDto` / `UpdateApprovalTemplateReqDto` 增加可选字段：

```ts
export class CreateApprovalTemplateReqDto {
  @ApiPropertyOptional({ description: '流程图（为空时使用 nodes）', type: Object })
  @IsOptional()
  @IsObject()
  flowGraph?: IApprovalFlowGraph
}
```

兼容策略：

1. 传 `flowGraph`：服务端校验图，归一化出 `nodes`，两者一起入库；
2. 只传 `nodes`：沿用现有逻辑，`flow_graph` 置空（旧客户端 / 脚本）；
3. 两者都传：以 `flowGraph` 为准，`nodes` 只做一致性校验。

模板详情接口同时返回 `flowGraph` 与 `nodes`，前端优先使用 `flowGraph`。

### 8.2 服务端图校验

新增 `server/apis/approval/template/flow-graph.validator.ts`，规则与前端一致，且是最终权威：

| 校验项 | 阶段 A | 阶段 B |
| --- | --- | --- |
| 唯一 `start`、至少一个 `end` | ✓ | ✓ |
| 节点 ID / 边 ID 唯一 | ✓ | ✓ |
| 边引用存在的节点 | ✓ | ✓ |
| 无自环、无重复边 | ✓ | ✓ |
| 无环 | ✓ | ✓ |
| 所有节点从 `start` 可达 | ✓ | ✓ |
| 所有路径最终到达 `end` | ✓ | ✓ |
| 审批节点单入单出 | ✓ | — |
| 审批节点名称非空且唯一 | ✓ | ✓ |
| 审批人配置完整（自选 / 部门主管除外） | ✓ | ✓ |
| 节点条件完整且字段存在于 `formSchema` | ✓ | — |
| 出边条件完整、至多一条默认边、优先级唯一 | — | ✓ |
| `end` 无出边、`start` 无入边 | ✓ | ✓ |

校验失败返回 `BadRequestException`，错误信息带节点名称，便于定位。

### 8.3 图 → 线性节点归一化（阶段 A）

```ts
export function normalizeFlowGraphToNodes(graph: IApprovalFlowGraph): NormalizedNode[] {
  const start = assertSingleNode(graph, 'start')
  const ordered: IApprovalFlowNode[] = []
  const visited = new Set<string>()

  let current = nextNode(graph, start.id)

  while (current && current.type !== 'end') {
    if (visited.has(current.id)) {
      throw new BadRequestException('流程图存在环')
    }

    visited.add(current.id)

    if (current.type === 'approval') {
      ordered.push(current)
    }

    current = nextNode(graph, current.id)
  }

  if (ordered.length === 0) {
    throw new BadRequestException('流程图至少需要一个审批节点')
  }

  return ordered.map((node, index) => ({
    nodeOrder: index + 1,
    nodeName: node.data.name.trim(),
    approverType: node.data.approverType!,
    approverValues: node.data.approverValues ?? [],
    multiMode: node.data.multiMode ?? 'ANY',
    allowTransfer: node.data.allowTransfer ?? true,
    condition: node.data.condition ?? null,
  }))
}
```

阶段 A 保存时同步写 `nodes`，工作流、统计、详情、快照全部无需改动。

### 8.4 运行时按图推进（阶段 B）

**快照**

提交时把 `flowGraph` 写入 `templateSnapshot`；之后的推进只读快照，避免模板修改影响在途单据。

**实例状态**

- `sys_approval_instance` 增加 `current_node_id varchar(64) null`；
- 保留 `current_node_order`，旧实例 / 旧快照继续使用；
- 任务表增加 `node_id varchar(64) null`，新任务同时写 `node_id` 与 `node_order`（顺序仅用于展示排序）。

**工作流**

`approval.workflow.ts` 的循环结构不变，仍以「读当前节点 → 等待决策 → 推进」为单位；
`loadWorkflowState` 与 `applyDecision` 内部改为：

```ts
// 1. 读取当前节点（节点 ID 优先，旧实例回退 nodeOrder）
// 2. 决策后找到当前节点的出边
const outgoing = graph.edges.filter(edge => edge.source === current.nodeId)

// 3. 按 priority 升序匹配条件；默认边兜底
const matched = outgoing
  .sort((a, b) => (a.data?.priority ?? 0) - (b.data?.priority ?? 0))
  .find(edge => !edge.data?.condition || evaluate(edge.data.condition, formData))

// 4. 下一节点：
//    - approval → 生成任务，等待下一轮决策
//    - cc       → 写 sys_approval_cc + 日志，自动继续
//    - end      → 结束实例
```

约束：

- 条件求值只使用提交时冻结的 `formData`，纯函数、无副作用；
- 下一节点在同一次 `ctx.step` 内确定并落库，保证重放一致；
- 合并节点按「任一入边到达即继续」，用实例上已执行节点集合去重；
- 抄送节点没有人工等待，写入 CC / 日志后继续走下一节点；
- 工作流步骤名继续用「轮次 + 节点 ID」拼接，保证循环内唯一。

### 8.5 前端展示兼容

- 详情接口继续返回 `nodes`（按执行顺序）；
- 阶段 B 增加 `currentNodeId`、节点类型与分支信息；
- 详情抽屉的「审批进度」在阶段 A 不变；阶段 B 按执行路径展示，未走到的分支置灰；
- 统计仍按节点名称聚合，阶段 B 增加 `nodeId` 维度避免同名节点串数据。

## 9. 兼容与迁移

1. **旧模板**：`flow_graph` 为空时，前端用现有 `nodes` 生成线性图，自动布局后回显；首次保存写入
   `flow_graph`，不触发 `version` 变化（仅新增编辑态数据）；
2. **在途实例**：只认提交时快照，阶段 B 上线后旧快照没有 `flowGraph`，继续走线性分支；
3. **回滚**：阶段 A 只要不读 `flow_graph` 即可回到节点表格；`nodes` 始终是运行时事实来源；
4. **API 兼容**：`nodes` 字段保留，允许旧前端 / 脚本继续写入；
5. **迁移顺序**：先加 `flow_graph` 列（可空），再上线前端与保存逻辑，最后按需回填历史模板。

## 10. 性能与可访问性

### 10.1 性能

- 设计器按标签页懒加载，Vue Flow 与 `@dagrejs/dagre` 进入独立 chunk；
- 节点数量按 200 个设计上限，超过时提示拆分模板；
- 画布开启 `onlyRenderVisibleElements`（视口外节点不渲染）；
- 节点配置面板用局部 `updateNodeData`，避免整图重建；
- 历史记录只存节点 / 边 JSON，不存 DOM，50 步上限。

### 10.2 可访问性

- 画布保留「表格视图」切换，键盘用户可继续用表格维护节点；
- 自定义节点加 `role="button"`、可读名称与选中状态；
- 工具栏按钮提供 `aria-label` 与快捷键提示；
- 删除、清空、自动布局等操作支持撤销。

## 11. 测试与验收

### 11.1 单元测试

- `flow-graph.ts`：图 → 线性节点、线性节点 → 图、自动布局、环检测、可达性；
- `flow-graph.validator.ts`：每条校验规则的正反用例；
- 阶段 B：条件匹配优先级、默认边、合并去重、抄送节点自动推进；
- 撤销重做：连续操作后状态一致。

### 11.2 组件 / E2E

- 打开抽屉 → 切换到流程设计 → 拖入节点 → 连线 → 配置审批人 → 保存 → 重新打开回显一致；
- 旧模板（无 `flow_graph`）打开后自动生成线性图，保存后不改变原有 `nodes` 语义；
- 阶段 B：提交两个不同表单值，分别命中不同分支，待办出现在正确审批人；
- 回归：现有节点表格、周期发起、批量同意、归档清理不受影响；
- 暗色模式下节点、边、MiniMap 可读。

### 11.3 阶段验收标准

**阶段 A**

- 画布可完成「开始 → N 个审批节点 → 结束」的编辑与保存；
- 保存后 `nodes` 与原表格保存结果完全一致（顺序、条件、审批人配置）；
- 旧模板打开、编辑、保存后工作流行为不变；
- 校验失败时能定位到具体节点。

**阶段 B**

- 条件边按优先级正确路由，默认边兜底；
- 抄送节点写入抄送记录且不产生待办；
- 结束节点正确结束实例并刷新状态；
- 旧实例、旧模板继续按线性逻辑运行；
- 详情与统计能反映实际执行路径。

## 12. 风险与对策

| 风险 | 说明 | 对策 |
| --- | --- | --- |
| 画布能分叉但运行时不走分支 | 阶段 A 只做可视化，容易误解 | UI 明确标注「当前为线性流程」；阶段 B 前不开放多出边 |
| 工作流确定性被破坏 | 图遍历、条件求值混入 `Date.now()` / 数据库实时值 | 只读快照；条件纯函数；步骤内确定下一节点；步骤名带节点 ID |
| 图与 `nodes` 不一致 | 前端 / 脚本绕过校验 | 服务端校验为权威；两者同时提交时以图为唯一来源并校验一致性 |
| Vue Flow 体积与样式冲突 | 新增依赖、默认主题与 Element Plus 不一致 | 懒加载；只用 `base.css`；节点样式走 CSS 变量 |
| 节点 / 边 ID 不稳定 | 复制粘贴、重新导入导致运行时错位 | 保存后 ID 不变；复制生成新 ID；快照记录 ID |
| 合并语义复杂 | 多分支汇合可能重复执行 | 阶段 B 只支持「任一入边到达即继续」，用已执行节点集合去重 |
| 历史模板迁移成本 | 一次性回填大量模板 | 按需生成，不做批量回填；首次编辑时写入 |
| `@xyflow/vue` 2.x 较新 | API 可能在小版本调整，旧 `@vue-flow/*` 示例不适用 | 锁定 `2.1.0`；Vue Flow 用法收敛在 `ApprovalFlowCanvas.vue` 一个文件，替换成本可控 |

## 13. 计划改动文件

### 前端

```text
web/views/biz/approval/components/template/ApprovalTemplateFlowPane.vue   新增
web/views/biz/approval/components/template/flow/*                          新增
web/views/biz/approval/components/ApprovalTemplateDrawer.vue               接入新标签页 / 保存 flowGraph
web/views/biz/approval/components/template/approval-template.shared.ts     节点类型复用 / 图类型引用
web/views/biz/approval/components/ApprovalDetailDrawer.vue                 阶段 B 路径展示
```

### 后端

```text
shared/types/approval-flow.ts                                              新增图类型
shared/dtos/for-api/approval-template.dto.ts                               增加 flowGraph
db/entities/sys-approval-template.entity.ts                                增加 flowGraph 列
db/migrations/Migration*.ts                                                新增 flow_graph 列
server/apis/approval/template/flow-graph.validator.ts                      新增图校验
server/apis/approval/template/flow-graph.normalizer.ts                     新增图 → 线性节点
server/apis/approval/template/template.service.ts                          保存 / 详情返回图
server/apis/approval/instance/instance.service.ts                          阶段 B 快照与按图推进
server/apis/approval/approval.workflow.ts                                  阶段 B 状态读取适配
db/entities/sys-approval-instance.entity.ts                                阶段 B current_node_id
db/entities/sys-approval-task.entity.ts                                    阶段 B node_id
```

## 14. 实施顺序

1. 依赖接入与最小画布 Demo（VueFlow + Background / Controls / MiniMap）；
2. 图类型、线性图生成、图 ↔ `nodes` 转换与前端校验；
3. 自定义节点、Palette、配置面板、连线约束；
4. 撤销重做、自动布局、工具栏、暗色适配；
5. 模板 DTO / 实体 / 迁移 / 服务端校验与归一化；
6. 模板抽屉切换与保存联调，旧模板回显验证；
7. 阶段 A 验收与回归（线性审批、周期发起、批量同意、归档）；
8. 阶段 B：边条件、抄送 / 结束节点、实例快照与按图推进；
9. 阶段 B 验收与历史实例兼容验证。

阶段 A 可以独立上线；阶段 B 是否推进，取决于业务是否真的需要条件分支。
