<script setup lang="ts">
/**
 * 顶部横向菜单
 *
 * 顶部与混合布局共用；点击只向外抛出路径，由布局决定是路由跳转还是新标签打开外链。
 */
import type { RouteRecordRaw } from 'vue-router'
import HeaderMenuItem from './HeaderMenuItem.vue'

defineOptions({
  name: 'HeaderMenu',
})

withDefaults(defineProps<{
  /** 已过滤的可见路由，结构与侧边栏一致 */
  routes: RouteRecordRaw[]
  /** 当前高亮菜单的完整路径 */
  activePath: string
  /** 混合布局下只展示一级菜单 */
  flat?: boolean
}>(), {
  flat: false,
})

const emit = defineEmits<{
  /** 菜单被点击，回传该节点的完整路径 */
  (e: 'select', path: string): void
}>()

function handleSelect(path: string) {
  emit('select', path)
}
</script>

<template>
  <el-menu
    class="header-menu"
    mode="horizontal"
    :default-active="activePath"
    @select="handleSelect"
  >
    <HeaderMenuItem
      v-for="item in routes"
      :key="item.path"
      :item="item"
      :flat="flat"
    />
  </el-menu>
</template>

<style scoped>
.header-menu {
  height: 100%;
  border-bottom: none;
  background: transparent;
}
</style>
