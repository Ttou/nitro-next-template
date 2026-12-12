<script setup lang="ts">
/** 节点面板：阶段 A 只开放审批节点，开始 / 结束固定保留 */
const emit = defineEmits<{
  add: []
}>()
</script>

<template>
  <div class="flow-palette">
    <div class="flow-palette__title">
      节点
    </div>
    <el-button type="primary" plain size="small" @click="emit('add')">
      添加审批节点
    </el-button>
    <p class="flow-palette__hint">
      开始与结束节点固定保留；新增节点会自动接在链路末尾，也可以从节点右侧拖线调整顺序。
    </p>
  </div>
</template>
