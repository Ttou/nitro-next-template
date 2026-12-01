import type { ConfigProviderProps } from 'element-plus'
import zhCN from 'element-plus/es/locale/lang/zh-cn'
import plusZhCN from 'plus-pro-components/es/locale/lang/zh-cn'
import { computed } from 'vue'

/**
 * Element Plus 全局配置
 *
 * 中文语言包合并 plus-pro-components 的文案，避免组件库未覆盖的词条回退为英文。
 * 返回 computed，便于后续接入可切换的语言设置而不改调用方。
 */
export function useElementPlusConfig() {
  const config = computed<Partial<ConfigProviderProps>>(() => ({
    locale: {
      ...zhCN,
      ...plusZhCN,
    },
    size: 'default',
  }))

  return config
}
