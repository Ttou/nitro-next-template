import { usePreferredDark } from '@vueuse/core'
import { defineStore } from 'pinia'
import { computed, ref, watchEffect } from 'vue'

export type ThemeMode = 'auto' | 'dark' | 'light'

export type LayoutMode = 'mixed' | 'side' | 'top'

export const DEFAULT_PRIMARY_COLOR = '#409eff'

/** 兼容旧版暗色开关写入的 `theme-appearance` 值 */
function readInitialThemeMode(): ThemeMode {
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
    const themeMode = ref<ThemeMode>(readInitialThemeMode())
    const layout = ref<LayoutMode>('side')
    const primaryColor = ref(DEFAULT_PRIMARY_COLOR)
    const showTabs = ref(true)
    const showBreadcrumb = ref(false)
    const fixedHeader = ref(false)
    const grayMode = ref(false)
    const colorWeak = ref(false)

    const preferredDark = usePreferredDark()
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

    function toggleTheme() {
      themeMode.value = isDark.value ? 'light' : 'dark'
    }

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
