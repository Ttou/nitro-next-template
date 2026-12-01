<script setup lang="ts">
/** 顶部菜单的单个节点，递归渲染子菜单；无子项或 `flat` 时渲染为可点击项 */
import type { RouteRecordRaw } from 'vue-router'

defineOptions({
  name: 'HeaderMenuItem',
})

defineProps<{
  item: RouteRecordRaw
  /** 混合布局下只展示一级菜单，不展开子菜单 */
  flat?: boolean
}>()
</script>

<template>
  <el-menu-item v-if="flat || !item.children?.length" :index="item.path">
    {{ item.meta?.title }}
  </el-menu-item>
  <el-sub-menu v-else :index="item.path">
    <template #title>
      {{ item.meta?.title }}
    </template>
    <HeaderMenuItem
      v-for="child in item.children"
      :key="child.path"
      :item="child"
    />
  </el-sub-menu>
</template>
