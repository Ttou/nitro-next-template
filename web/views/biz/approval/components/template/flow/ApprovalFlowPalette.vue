<script setup lang="ts">
/** 节点面板：审批节点可多分支，抄送节点只知会 */
const emit = defineEmits<{
  addApproval: []
  addCc: []
}>()
</script>

<template>
  <div class="flow-palette">
    <div class="flow-palette__title">
      节点
    </div>
    <div class="flow-palette__actions">
      <el-button type="primary" plain size="small" @click="emit('addApproval')">
        添加审批节点
      </el-button>
      <el-button type="warning" plain size="small" @click="emit('addCc')">
        添加抄送节点
      </el-button>
    </div>
    <p class="flow-palette__hint">
      一个节点可以连出多条线形成分支：条件边按优先级匹配，留一条不配条件的默认边兜底。
    </p>
  </div>
</template>
