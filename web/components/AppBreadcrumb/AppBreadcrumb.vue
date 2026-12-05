<script setup lang="ts">
/**
 * 面包屑
 *
 * 按 `route.matched` 生成层级，点击可回到上级；首页节点在非首页时补在最前面。
 */
import { Icon } from '@iconify/vue'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useUserStore } from '~web/store'

defineOptions({
  name: 'AppBreadcrumb',
})

interface IBreadcrumbItem {
  title: string
  path: string
  to: string
}

const route = useRoute()
const userStore = useUserStore()

/** 当前路由对应的一串面包屑节点，无标题的中间层会被剔除 */
const items = computed<IBreadcrumbItem[]>(() => {
  const matched = route.matched
    .filter(record => record.meta?.hideInBreadcrumb !== true)
    .map((record) => {
      const metaTitle = record.meta?.title
      const title = typeof metaTitle === 'string' && metaTitle
        ? metaTitle
        : typeof record.name === 'string'
          ? record.name
          : ''
      // path 仅用于去重与 key，to 优先取 redirect，保证目录节点可跳转
      const to = typeof record.redirect === 'string'
        ? record.redirect
        : record.path

      return { title, path: record.path, to }
    })
    .filter(item => item.title)

  // 包装路由与子路由路径可能相同，去重后避免面包屑重复
  return matched.filter((item, index) => index === 0 || item.path !== matched[index - 1].path)
})

const isHome = computed(() => route.path === userStore.homePath)
</script>

<template>
  <div v-if="items.length > 0" class="appBreadcrumb">
    <el-breadcrumb separator="/">
      <el-breadcrumb-item v-if="!isHome" :to="userStore.homePath">
        <Icon icon="ep:home-filled" class="appBreadcrumb__home" />
      </el-breadcrumb-item>
      <el-breadcrumb-item
        v-for="(item, index) in items"
        :key="item.path"
        :to="index < items.length - 1 ? item.to : undefined"
      >
        {{ item.title }}
      </el-breadcrumb-item>
    </el-breadcrumb>
  </div>
</template>

<style scoped>
.appBreadcrumb {
  padding: 16px 20px 0;
  font-size: 13px;
}

.appBreadcrumb__home {
  vertical-align: -2px;
}
</style>
