<script setup lang="ts">
/**
 * 流程设计标签页：懒加载画布，并把图数据同步给模板抽屉。
 *
 * 阶段 B 起流程图是运行时依据：支持条件分支与抄送节点，保存时由服务端校验并归一化。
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
    条件分支配置在连线上：同源多条出边时按优先级匹配条件，留一条默认边兜底；抄送节点只知会不产生待办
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
  flex: 1;
  align-items: center;
  justify-content: center;

  min-height: 320px;
  border: 1px dashed var(--el-border-color-lighter);
  border-radius: 8px;

  font-size: 13px;
  color: var(--el-text-color-secondary);
}
</style>
