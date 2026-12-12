<script setup lang="ts">
/** 抄送节点卡片：名称、抄送人数与左右连接点 */
import type { IApprovalFlowNodeData } from '~shared/types'
import { Handle, Position } from '@xyflow/vue'
import { computed } from 'vue'

const props = defineProps<{
  data: IApprovalFlowNodeData
  selected?: boolean
  branch?: boolean
}>()

const ccText = computed(() => {
  const count = props.data.ccUserIds?.length ?? 0

  return count === 0
    ? '未选择抄送人'
    : `${count} 人抄送`
})
</script>

<template>
  <div class="flow-node flow-node--cc" :class="{ 'is-selected': selected }">
    <Handle type="target" :position="Position.Left" />
    <div class="flow-node__header">
      <span class="flow-node__title">{{ data.name || '抄送' }}</span>
      <span v-if="branch" class="flow-node__branch">分支</span>
    </div>
    <div class="flow-node__meta">
      {{ ccText }}
    </div>
    <Handle type="source" :position="Position.Right" />
  </div>
</template>
