<script setup lang="ts">
/** 画布工具栏：撤销 / 重做、自动布局与视口操作 */
defineProps<{
  canUndo: boolean
  canRedo: boolean
}>()

const emit = defineEmits<{
  undo: []
  redo: []
  layout: []
  fit: []
  zoomIn: []
  zoomOut: []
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
    <el-button size="small" @click="emit('fit')">
      适应画布
    </el-button>
    <el-button size="small" @click="emit('zoomOut')">
      缩小
    </el-button>
    <el-button size="small" @click="emit('zoomIn')">
      放大
    </el-button>
  </div>
</template>
