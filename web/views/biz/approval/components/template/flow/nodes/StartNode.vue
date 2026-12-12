<script setup lang="ts">
/** 开始节点：只有出边 */
import { Handle, Position } from '@xyflow/vue'
</script>

<template>
  <div class="flow-node flow-node--terminal flow-node--start">
    开始
    <Handle type="source" :position="Position.Right" />
  </div>
</template>
