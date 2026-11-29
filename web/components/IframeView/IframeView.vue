<script setup lang="ts">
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
