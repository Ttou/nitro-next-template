<script setup lang="ts">
/** 画布工具栏：撤销 / 重做与自动布局；缩放、适应画布由画布左下角控件提供 */
defineProps<{
  canUndo: boolean
  canRedo: boolean
}>()

const emit = defineEmits<{
  undo: []
  redo: []
  layout: []
}>()
</script>

<template>
  <div class="flow-toolbar">
    <el-button size="small" :disabled="!canUndo" @click="emit('undo')">
      撤销
    </el-button>
    <el-button size="small" :disabled="!canRedo" @click="emit('redo')">
      重做
    </el-button>
    <el-button size="small" @click="emit('layout')">
      自动布局
    </el-button>
  </div>
</template>
