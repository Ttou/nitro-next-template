<script setup lang="ts">
/**
 * 流程配置面板：选中审批 / 抄送节点或连线后编辑对应配置。
 *
 * 面板只向外发 patch，由画布统一更新数据与历史记录。
 */
import type { Edge, Node } from '@xyflow/vue'
import type { IApprovalFlowEdgeData, IApprovalFlowNodeData, IApprovalNodeCondition } from '~shared/types'
import type { ConditionFieldOption, SelectOption } from '../approval-template.shared'
import { ApprovalMultiModeEnum } from '~shared/enums'
import { APPROVER_TYPE_OPTIONS } from '../approval-template.shared'
import FlowConditionEditor from './FlowConditionEditor.vue'

const props = defineProps<{
  node: Node<IApprovalFlowNodeData> | null
  edge: Edge | null
  edgeDescription: string
  userOptions: SelectOption[]
  roleOptions: SelectOption[]
  conditionFieldOptions: ConditionFieldOption[]
}>()

const emit = defineEmits<{
  update: [patch: Partial<IApprovalFlowNodeData>]
  updateEdge: [patch: Partial<IApprovalFlowEdgeData>]
  remove: []
  removeEdge: []
}>()

/** 审批人候选：按节点类型切换用户 / 角色 */
function approverOptions(type?: string) {
  return type === 'ROLE'
    ? props.roleOptions
    : props.userOptions
}

/** 边条件为空即默认边：多出边时必须有且只有一条 */
function handleEdgeCondition(condition: IApprovalNodeCondition | null) {
  emit('updateEdge', {
    condition: condition ?? null,
  })
}

function handleEdgePriority(priority?: number) {
  emit('updateEdge', {
    priority: priority ?? 0,
  })
}
</script>

<template>
  <div class="flow-config">
    <template v-if="node && node.type === 'approval'">
      <div class="flow-config__title">
        审批节点
      </div>
      <el-form :model="node.data" label-width="84px" size="small">
        <el-form-item label="节点名称" required>
          <el-input
            :model-value="node.data.name"
            placeholder="如 部门审批"
            @update:model-value="emit('update', { name: $event })"
          />
        </el-form-item>
        <el-form-item label="审批人类型">
          <el-select
            :model-value="node.data.approverType"
            @update:model-value="emit('update', { approverType: $event, approverValues: [] })"
          >
            <el-option
              v-for="item in APPROVER_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="审批人" required>
          <span v-if="node.data.approverType === 'SELF_SELECT'" class="flow-config__hint">发起时由申请人选择</span>
          <span v-else-if="node.data.approverType === 'DEPT_LEADER'" class="flow-config__hint">发起人所在部门负责人</span>
          <el-select
            v-else
            :model-value="node.data.approverValues ?? []"
            multiple
            filterable
            collapse-tags
            @update:model-value="emit('update', { approverValues: $event })"
          >
            <el-option
              v-for="item in approverOptions(node.data.approverType)"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="多人审批">
          <el-select
            :model-value="node.data.multiMode"
            @update:model-value="emit('update', { multiMode: $event })"
          >
            <el-option
              v-for="item in ApprovalMultiModeEnum.items"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="允许转交">
          <el-switch
            :model-value="node.data.allowTransfer !== false"
            @update:model-value="emit('update', { allowTransfer: $event })"
          />
        </el-form-item>
      </el-form>
      <el-button class="flow-config__remove" type="danger" plain size="small" @click="emit('remove')">
        删除节点
      </el-button>
    </template>

    <template v-else-if="node && node.type === 'cc'">
      <div class="flow-config__title">
        抄送节点
      </div>
      <el-form :model="node.data" label-width="84px" size="small">
        <el-form-item label="节点名称" required>
          <el-input
            :model-value="node.data.name"
            placeholder="如 知会财务"
            @update:model-value="emit('update', { name: $event })"
          />
        </el-form-item>
        <el-form-item label="抄送人" required>
          <el-select
            :model-value="node.data.ccUserIds ?? []"
            multiple
            filterable
            collapse-tags
            placeholder="选择抄送人"
            @update:model-value="emit('update', { ccUserIds: $event })"
          >
            <el-option
              v-for="item in userOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <p class="flow-config__hint">
        抄送只知会，不产生待办，流程到达该节点时自动继续。
      </p>
      <el-button class="flow-config__remove" type="danger" plain size="small" @click="emit('remove')">
        删除节点
      </el-button>
    </template>

    <template v-else-if="edge">
      <div class="flow-config__title">
        连线配置
      </div>
      <p class="flow-config__hint">
        {{ edgeDescription }}
      </p>
      <el-form label-width="84px" size="small">
        <el-divider content-position="left">
          分支条件
        </el-divider>
        <FlowConditionEditor
          :condition="edge.data?.condition"
          :field-options="conditionFieldOptions"
          @update="handleEdgeCondition"
        />
        <el-form-item v-if="edge.data?.condition" label="优先级">
          <el-input-number
            :model-value="edge.data?.priority ?? 0"
            :min="0"
            :max="99"
            size="small"
            controls-position="right"
            @update:model-value="handleEdgePriority"
          />
        </el-form-item>
      </el-form>
      <p class="flow-config__hint">
        条件为空即默认边；同一节点有多条出边时，必须保留一条默认边作为兜底。
      </p>
      <el-button class="flow-config__remove" type="danger" plain size="small" @click="emit('removeEdge')">
        删除连线
      </el-button>
    </template>

    <el-empty v-else description="选中节点或连线后可配置" :image-size="72" />
  </div>
</template>
