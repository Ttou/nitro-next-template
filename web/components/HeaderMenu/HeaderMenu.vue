<script setup lang="ts">
import type { RouteRecordRaw } from 'vue-router'
import HeaderMenuItem from './HeaderMenuItem.vue'

defineOptions({
  name: 'HeaderMenu',
})

withDefaults(defineProps<{
  routes: RouteRecordRaw[]
  activePath: string
  /** 混合布局下只展示一级菜单 */
  flat?: boolean
}>(), {
  flat: false,
})

const emit = defineEmits<{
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
  background: transparent;
  border-bottom: none;
}
</style>
