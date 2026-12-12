<script setup lang="ts">
/**
 * 流程设计标签页：懒加载画布，并把图数据同步给模板抽屉。
 *
 * 阶段 A 的画布只保证「开始 → 审批链 → 结束」，保存时服务端会归一化成节点表。
 */
import type { IApprovalFlowGraph } from '~shared/types'
import type { ConditionFieldOption, SelectOption } from '../approval-template.shared'
import { defineAsyncComponent, ref } from 'vue'

const props = defineProps<{
  userOptions: SelectOption[]
  roleOptions: SelectOption[]
  conditionFieldOptions: ConditionFieldOption[]
}>()

const flowGraph = defineModel<IApprovalFlowGraph>('flowGraph', {
  required: true,
})

const ApprovalFlowCanvas = defineAsyncComponent(() => import('./flow/ApprovalFlowCanvas.vue'))
const canvasRef = ref<{ flush: () => IApprovalFlowGraph }>()

function handleChange(graph: IApprovalFlowGraph) {
  flowGraph.value = graph
}

defineExpose({
  /** 保存或切回节点表前，强制同步画布最新状态 */
  flush(): IApprovalFlowGraph {
    return canvasRef.value?.flush() ?? flowGraph.value
  },
})
</script>

<template>
  <div class="template-section__hint template-pane__hint">
    画布按线性顺序执行：开始 → 审批节点 → 结束；拖线只能单入单出，保存后会同步到节点表
  </div>
  <Suspense>
    <ApprovalFlowCanvas
      ref="canvasRef"
      :graph="flowGraph"
      :user-options="props.userOptions"
      :role-options="props.roleOptions"
      :condition-field-options="props.conditionFieldOptions"
      @change="handleChange"
    />
    <template #fallback>
      <div class="flow-loading">
        画布加载中…
      </div>
    </template>
  </Suspense>
</template>

<style scoped>
.flow-loading {
  display: flex;
  align-items: center;
  justify-content: center;

  height: 660px;
  border: 1px dashed var(--el-border-color-lighter);
  border-radius: 8px;

  font-size: 13px;
  color: var(--el-text-color-secondary);
}
</style>
