<script setup lang="ts">
/**
 * 外链页面容器
 *
 * 用 iframe 承载第三方系统，`title` 取自当前路由元信息，便于无障碍识别。
 */
import { computed } from 'vue'
import { useRoute } from 'vue-router'

defineOptions({
  name: 'IframeView',
})

const props = defineProps<{
  src: string
}>()

const route = useRoute()
const title = computed(() => String(route.meta?.title ?? '外链页面'))
</script>

<template>
  <div class="auto-page">
    <iframe class="iframe" :src="props.src" :title="title" allowfullscreen />
  </div>
</template>

<style scoped>
.iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}
</style>
