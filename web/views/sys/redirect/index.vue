<script setup lang="ts">
/**
 * 重定向中转页：把通配路由捕获的 path 重新拼接为站内路径并保留 query。
 */
import { joinURL } from 'ufo'
import { useRoute, useRouter } from 'vue-router'

defineOptions({
  name: 'RedirectView',
})

const route = useRoute()
const router = useRouter()

const { params, query } = route
const path = params.path as string

// 进入页面立即重定向；joinURL 负责补全前导斜杠并合并路径段
router.replace({
  path: path
    ? joinURL('/', path)
    : '/',
  query,
})
</script>

<template>
  <section />
</template>
