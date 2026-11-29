<script setup lang="ts">
import { useSettingStore } from '~web/store'
import { useElementPlusConfig } from './hooks'

const config = useElementPlusConfig()

// 应用启动即恢复主题、主题色与界面效果，登录页同样生效
useSettingStore()
</script>

<template>
  <el-config-provider v-bind="config">
    <el-watermark style="height: 100%;">
      <router-view />
    </el-watermark>
  </el-config-provider>
</template>
