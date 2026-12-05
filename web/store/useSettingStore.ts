import { usePreferredDark } from '@vueuse/core'
import { defineStore } from 'pinia'
import { computed, ref, watchEffect } from 'vue'

export type IThemeMode = 'auto' | 'dark' | 'light'

export type ILayoutMode = 'mixed' | 'side' | 'top'

/** 默认主题色，与 Element Plus 的 `--el-color-primary` 初始值一致 */
export const DEFAULT_PRIMARY_COLOR = '#409eff'

/** 兼容旧版暗色开关写入的 `theme-appearance` 值 */
function readInitialThemeMode(): IThemeMode {
  return localStorage.getItem('theme-appearance') === 'dark'
    ? 'dark'
    : 'light'
}

function parseHexColor(color: string) {
  const hex = color.replace('#', '')
  const full = hex.length === 3
    ? hex.split('').map(char => char + char).join('')
    : hex

  if (!/^[\da-f]{6}$/i.test(full)) {
    return null
  }

  return [0, 2, 4].map(index => Number.parseInt(full.slice(index, index + 2), 16))
}

/** 按权重将颜色向目标色混合，用于生成 Element Plus 的主题色梯度 */
function mixColor(color: string, target: string, weight: number) {
  const sourceRgb = parseHexColor(color)
  const targetRgb = parseHexColor(target)

  if (!sourceRgb || !targetRgb) {
    return color
  }

  const mixed = sourceRgb.map((channel, index) => Math.round(channel * (1 - weight) + targetRgb[index] * weight))

  return `#${mixed.map(channel => channel.toString(16).padStart(2, '0')).join('')}`
}

function applyPrimaryColor(color: string) {
  const style = document.documentElement.style

  style.setProperty('--el-color-primary', color)

  for (const level of [3, 5, 7, 8, 9]) {
    style.setProperty(`--el-color-primary-light-${level}`, mixColor(color, '#ffffff', level / 10))
  }

  style.setProperty('--el-color-primary-dark-2', mixColor(color, '#000000', 0.2))
}

export const useSettingStore = defineStore(
  'setting',
  () => {
    /** 亮暗模式，`auto` 跟随系统偏好 */
    const themeMode = ref<IThemeMode>(readInitialThemeMode())
    /** 整体布局：侧边栏 / 顶部 / 混合 */
    const layout = ref<ILayoutMode>('side')
    /** 主题色，写入后由 watchEffect 生成 Element Plus 色阶变量 */
    const primaryColor = ref(DEFAULT_PRIMARY_COLOR)
    /** 是否显示多标签页 */
    const showTabs = ref(true)
    /** 是否显示面包屑，默认关闭以节省首屏高度 */
    const showBreadcrumb = ref(false)
    /** 顶栏是否固定，滚动内容时保持可见 */
    const fixedHeader = ref(false)
    /** 灰色模式，整站降饱和，常用于哀悼日 */
    const grayMode = ref(false)
    /** 色弱模式，通过反色滤镜提升可辨识度 */
    const colorWeak = ref(false)

    const preferredDark = usePreferredDark()
    /** 实际生效的暗色状态：手动指定优先，auto 时取系统偏好 */
    const isDark = computed(() => themeMode.value === 'dark' || (themeMode.value === 'auto' && preferredDark.value))

    watchEffect(() => {
      document.documentElement.classList.toggle('dark', isDark.value)
    })

    watchEffect(() => {
      applyPrimaryColor(primaryColor.value)
    })

    watchEffect(() => {
      document.documentElement.style.filter = grayMode.value
        ? 'grayscale(100%)'
        : colorWeak.value
          ? 'invert(80%)'
          : ''
    })

    /** 在当前明暗之间切换，会把 `auto` 固化为具体模式 */
    function toggleTheme() {
      themeMode.value = isDark.value ? 'light' : 'dark'
    }

    /** 恢复全部外观设置到默认值，不重置业务数据 */
    function resetSettings() {
      themeMode.value = 'light'
      layout.value = 'side'
      primaryColor.value = DEFAULT_PRIMARY_COLOR
      showTabs.value = true
      showBreadcrumb.value = false
      fixedHeader.value = false
      grayMode.value = false
      colorWeak.value = false
    }

    return {
      themeMode,
      layout,
      primaryColor,
      showTabs,
      showBreadcrumb,
      fixedHeader,
      grayMode,
      colorWeak,
      isDark,
      toggleTheme,
      resetSettings,
    }
  },
  {
    persist: true,
  },
)
