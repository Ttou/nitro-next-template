<script setup lang="ts">
/** 审批节点卡片：名称、审批人摘要、条件角标与左右连接点 */
import type { IApprovalFlowNodeData } from '~shared/types'
import { Handle, Position } from '@xyflow/vue'
import { computed } from 'vue'

const props = defineProps<{
  data: IApprovalFlowNodeData
  selected?: boolean
  /** 出边多于一条时标记为分支节点 */
  branch?: boolean
}>()

const approverText = computed(() => {
  if (props.data.approverType === 'SELF_SELECT') {
    return '发起人自选'
  }

  if (props.data.approverType === 'DEPT_LEADER') {
    return '部门负责人'
  }

  const count = props.data.approverValues?.length ?? 0

  if (count === 0) {
    return '未选择审批人'
  }

  const modeText = props.data.multiMode === 'ALL'
    ? '会签'
    : '或签'

  return `${count} 人 · ${modeText}`
})
</script>

<template>
  <div class="flow-node flow-node--approval" :class="{ 'is-selected': selected }">
    <Handle type="target" :position="Position.Left" />
    <div class="flow-node__header">
      <span class="flow-node__title">{{ data.name || '未命名节点' }}</span>
      <span v-if="branch" class="flow-node__branch">分支</span>
      <span v-else-if="data.allowTransfer !== false" class="flow-node__tag">可转交</span>
    </div>
    <div class="flow-node__meta">
      {{ approverText }}
    </div>
    <Handle type="source" :position="Position.Right" />
  </div>
</template>
