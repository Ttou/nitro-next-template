<script setup lang="ts">
/**
 * 偏好设置抽屉
 *
 * 集中调整布局、亮暗模式、主题色与界面效果，所有改动直接写入 setting store 并持久化。
 * 对外只暴露 `open()`，由布局的顶栏按钮触发。
 */
import { storeToRefs } from 'pinia'
import { ref } from 'vue'
import { useSettingStore } from '~web/store'

defineOptions({
  name: 'SettingDrawer',
})

/** 常用主题色，取自 Element Plus 及主流后台配色；也可通过取色器自定义 */
const PRESET_COLORS = [
  '#409eff',
  '#1890ff',
  '#2f54eb',
  '#722ed1',
  '#eb2f96',
  '#f5222d',
  '#fa8c16',
  '#52c41a',
  '#13c2c2',
]

const visible = ref(false)
const settingStore = useSettingStore()
const {
  themeMode,
  layout,
  primaryColor,
  showTabs,
  showBreadcrumb,
  fixedHeader,
  grayMode,
  colorWeak,
} = storeToRefs(settingStore)

/** 打开抽屉 */
function open() {
  visible.value = true
}

function handleReset() {
  settingStore.resetSettings()
}

defineExpose({
  open,
})
</script>

<template>
  <el-drawer
    v-model="visible"
    title="偏好设置"
    size="320px"
    append-to-body
    class="setting-drawer"
  >
    <div class="setting-drawer__content">
      <section class="setting-drawer__section">
        <h3 class="setting-drawer__title">
          布局
        </h3>
        <el-radio-group v-model="layout">
          <el-radio-button value="side">
            侧边栏
          </el-radio-button>
          <el-radio-button value="top">
            顶部
          </el-radio-button>
          <el-radio-button value="mixed">
            混合
          </el-radio-button>
        </el-radio-group>
      </section>

      <section class="setting-drawer__section">
        <h3 class="setting-drawer__title">
          主题模式
        </h3>
        <el-radio-group v-model="themeMode">
          <el-radio-button value="light">
            亮色
          </el-radio-button>
          <el-radio-button value="dark">
            暗色
          </el-radio-button>
          <el-radio-button value="auto">
            跟随系统
          </el-radio-button>
        </el-radio-group>
      </section>

      <section class="setting-drawer__section">
        <h3 class="setting-drawer__title">
          主题色
        </h3>
        <div class="setting-drawer__colors">
          <button
            v-for="color in PRESET_COLORS"
            :key="color"
            type="button"
            class="setting-drawer__color"
            :class="{ 'is-active': primaryColor.toLowerCase() === color }"
            :style="{ backgroundColor: color }"
            :aria-label="color"
            @click="primaryColor = color"
          />
          <el-color-picker v-model="primaryColor" />
        </div>
      </section>

      <section class="setting-drawer__section">
        <h3 class="setting-drawer__title">
          界面显示
        </h3>
        <div class="setting-drawer__row">
          <span>显示标签页</span>
          <el-switch v-model="showTabs" />
        </div>
        <div class="setting-drawer__row">
          <span>显示面包屑</span>
          <el-switch v-model="showBreadcrumb" />
        </div>
        <div class="setting-drawer__row">
          <span>固定顶栏</span>
          <el-switch v-model="fixedHeader" />
        </div>
      </section>

      <section class="setting-drawer__section">
        <h3 class="setting-drawer__title">
          界面效果
        </h3>
        <div class="setting-drawer__row">
          <span>灰色模式</span>
          <el-switch v-model="grayMode" />
        </div>
        <div class="setting-drawer__row">
          <span>色弱模式</span>
          <el-switch v-model="colorWeak" />
        </div>
      </section>

      <el-button class="setting-drawer__reset" @click="handleReset">
        恢复默认设置
      </el-button>
    </div>
  </el-drawer>
</template>

<style scoped>
.setting-drawer__content {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.setting-drawer__title {
  margin-bottom: 12px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.setting-drawer__colors {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.setting-drawer__color {
  cursor: pointer;

  width: 22px;
  height: 22px;
  border: 2px solid transparent;
  border-radius: 4px;
}

.setting-drawer__color.is-active {
  border-color: var(--el-text-color-primary);
}

.setting-drawer__row {
  display: flex;
  align-items: center;
  justify-content: space-between;

  padding: 8px 0;

  font-size: 13px;
  color: var(--el-text-color-regular);
}

.setting-drawer__reset {
  width: 100%;
}
</style>
