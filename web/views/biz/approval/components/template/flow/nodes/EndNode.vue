<script setup lang="ts">
/** 结束节点：只有入边 */
import { Handle, Position } from '@xyflow/vue'
</script>

<template>
  <div class="flow-node flow-node--terminal flow-node--end">
    结束
    <Handle type="target" :position="Position.Left" />
  </div>
</template>
