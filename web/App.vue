<script setup lang="ts">
/**
 * 应用根组件
 *
 * 挂载 Element Plus 全局配置与页面水印；启动即实例化 setting store，
 * 让主题、主题色与界面效果在登录页也生效。
 */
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
