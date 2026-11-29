<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { useSettingStore } from '~web/store'

defineOptions({
  name: 'DarkToggle',
})

const settingStore = useSettingStore()
</script>

<template>
  <el-tooltip
    :content="settingStore.isDark ? '切换到亮色' : '切换到暗色'"
    placement="bottom"
  >
    <el-button text circle @click="settingStore.toggleTheme()">
      <Icon :icon="settingStore.isDark ? 'ep:sunny' : 'ep:moon'" />
    </el-button>
  </el-tooltip>
</template>
