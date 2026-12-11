<script setup lang="ts">
/**
 * 菜单搜索浮层
 *
 * 交互参考 VitePress 站内搜索：Ctrl / ⌘ + K 唤起，输入即过滤，方向键切换结果、
 * 回车跳转、Esc 关闭；命中关键字在标题与层级中以 mark 高亮。
 * 菜单树由调用方传入，组件只负责检索、键盘导航与展示。
 */
import type { SearchMenuItem } from '~web/utils'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'

defineOptions({
  name: 'MenuSearch',
})

const props = defineProps<{
  /** 可跳转的叶子菜单，由调用方按当前菜单树计算 */
  items: SearchMenuItem[]
}>()

const emit = defineEmits<{
  /** 选中某条结果，由调用方决定路由跳转还是打开外链 */
  select: [item: SearchMenuItem]
}>()

/** 结果条数上限，菜单较多时避免一次性渲染过长 */
const MAX_RESULTS = 12

const visible = ref(false)
const keyword = ref('')
const activeIndex = ref(0)
const inputRef = useTemplateRef<HTMLInputElement>('inputRef')
const listRef = useTemplateRef<HTMLElement>('listRef')

/** 关键字检索：标题优先，其次层级与路径，同级按标题长度排序 */
const results = computed(() => {
  const query = keyword.value.trim().toLowerCase()

  if (!query) {
    return []
  }

  return props.items
    .map((item) => {
      const title = item.title.toLowerCase()
      const hierarchy = [...item.parents, item.title].join(' / ').toLowerCase()

      const rank = title.startsWith(query)
        ? 0
        : title.includes(query)
          ? 1
          : hierarchy.includes(query)
            ? 2
            : item.path.toLowerCase().includes(query)
              ? 3
              : -1

      return { item, rank, length: item.title.length }
    })
    .filter(entry => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.length - b.length)
    .slice(0, MAX_RESULTS)
    .map(entry => entry.item)
})

/** 把文本按关键字切成普通/命中片段，交由模板渲染 mark */
function highlightParts(text: string, query: string) {
  const keywordText = query.trim()
  const parts: { text: string, match: boolean }[] = []

  if (!keywordText) {
    return [
      { text, match: false },
    ]
  }

  const lowerText = text.toLowerCase()
  const lowerKeyword = keywordText.toLowerCase()
  let cursor = 0
  let index = lowerText.indexOf(lowerKeyword)

  while (index !== -1) {
    if (index > cursor) {
      parts.push({
        text: text.slice(cursor, index),
        match: false,
      })
    }

    parts.push({
      text: text.slice(index, index + keywordText.length),
      match: true,
    })
    cursor = index + keywordText.length
    index = lowerText.indexOf(lowerKeyword, cursor)
  }

  if (cursor < text.length) {
    parts.push({
      text: text.slice(cursor),
      match: false,
    })
  }

  return parts
}

function open() {
  keyword.value = ''
  activeIndex.value = 0
  visible.value = true
}

function close() {
  visible.value = false
}

function select(item: SearchMenuItem) {
  close()
  emit('select', item)
}

/** 上下键切换选中项，越界时回环，并保证选中项在可视区域内 */
async function moveActive(step: number) {
  const total = results.value.length

  if (!total) {
    return
  }

  activeIndex.value = (activeIndex.value + step + total) % total

  await nextTick()
  listRef.value?.querySelector<HTMLElement>('.is-active')?.scrollIntoView({ block: 'nearest' })
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    return
  }

  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    void moveActive(event.key === 'ArrowDown'
      ? 1
      : -1)
    return
  }

  if (event.key === 'Enter') {
    event.preventDefault()

    const item = results.value[activeIndex.value]

    if (item) {
      select(item)
    }
  }
}

/** 全局快捷键：Ctrl / ⌘ + K 打开或关闭 */
function handleShortcut(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()

    if (visible.value) {
      close()
    }
    else {
      open()
    }
  }
}

/** 关键字变化后把选中项重置到第一条 */
watch(keyword, () => {
  activeIndex.value = 0
})

watch(visible, async (value) => {
  // 浮层打开期间锁定页面滚动，避免背景跟随滚动
  document.body.style.overflow = value
    ? 'hidden'
    : ''

  if (value) {
    await nextTick()
    inputRef.value?.focus()
  }
})

onMounted(() => {
  window.addEventListener('keydown', handleShortcut)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleShortcut)
  document.body.style.overflow = ''
})

defineExpose({ open })
</script>

<template>
  <Teleport to="body">
    <Transition name="menu-search">
      <div
        v-if="visible"
        class="menu-search"
        @click.self="close"
        @keydown="handleKeydown"
      >
        <div class="menu-search__panel">
          <div class="menu-search__field">
            <Icon icon="ep:search" class="menu-search__field-icon" />
            <input
              ref="inputRef"
              v-model="keyword"
              class="menu-search__input"
              type="text"
              placeholder="搜索菜单"
              autocomplete="off"
              spellcheck="false"
            >
            <button class="menu-search__esc" type="button" @click="close">
              esc
            </button>
          </div>

          <ul v-if="results.length" ref="listRef" class="menu-search__list">
            <li
              v-for="(item, index) in results"
              :key="item.path"
              class="menu-search__item"
              :class="{ 'is-active': index === activeIndex }"
              @mouseenter="activeIndex = index"
              @click="select(item)"
            >
              <Icon
                :icon="item.frameUrl ? 'ep:link' : 'ep:document'"
                class="menu-search__item-icon"
              />
              <div class="menu-search__item-body">
                <div class="menu-search__item-title">
                  <template
                    v-for="(part, partIndex) in highlightParts(item.title, keyword)"
                    :key="partIndex"
                  >
                    <mark v-if="part.match">{{ part.text }}</mark>
                    <template v-else>
                      {{ part.text }}
                    </template>
                  </template>
                </div>
                <div class="menu-search__item-meta">
                  <span v-if="item.parents.length" class="menu-search__item-parent">
                    <template
                      v-for="(part, partIndex) in highlightParts(item.parents.join(' / '), keyword)"
                      :key="partIndex"
                    >
                      <mark v-if="part.match">{{ part.text }}</mark>
                      <template v-else>{{ part.text }}</template>
                    </template>
                  </span>
                  <span class="menu-search__item-path">{{ item.path }}</span>
                </div>
              </div>
            </li>
          </ul>

          <div v-else class="menu-search__empty">
            {{ keyword.trim() ? `没有匹配「${keyword.trim()}」的菜单` : '输入关键字搜索菜单' }}
          </div>

          <div class="menu-search__footer">
            <span class="menu-search__hint"><kbd>↑</kbd><kbd>↓</kbd> 切换</span>
            <span class="menu-search__hint"><kbd>↵</kbd> 打开</span>
            <span class="menu-search__hint"><kbd>esc</kbd> 关闭</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.menu-search {
  position: fixed;
  z-index: 3000;
  inset: 0;

  display: flex;
  align-items: flex-start;
  justify-content: center;

  padding: 10vh 16px 16px;

  background: rgb(0 0 0 / 55%);
}

.menu-search__panel {
  overflow: hidden;
  display: flex;
  flex-direction: column;

  width: min(560px, 100%);
  max-height: 60vh;
  border: 1px solid var(--el-border-color);
  border-radius: 12px;

  background: var(--el-bg-color-overlay);
  box-shadow: var(--el-box-shadow-dark);
}

.menu-search__field {
  display: flex;
  gap: 8px;
  align-items: center;

  height: 48px;
  padding: 0 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.menu-search__field-icon {
  flex: none;
  font-size: 18px;
  color: var(--el-text-color-secondary);
}

.menu-search__input {
  flex: 1;

  min-width: 0;
  padding: 0;
  border: none;

  font-size: 15px;
  color: var(--el-text-color-primary);

  background: transparent;
  outline: none;
}

.menu-search__input::placeholder {
  color: var(--el-text-color-placeholder);
}

.menu-search__esc {
  cursor: pointer;

  flex: none;

  padding: 2px 6px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;

  font-size: 11px;
  color: var(--el-text-color-secondary);

  background: var(--el-fill-color-light);
}

.menu-search__list {
  overflow-y: auto;
  flex: 1;

  min-height: 0;
  margin: 0;
  padding: 8px;

  list-style: none;
}

.menu-search__item {
  cursor: pointer;

  display: flex;
  gap: 10px;
  align-items: flex-start;

  padding: 8px 10px;
  border-radius: 8px;
}

.menu-search__item.is-active {
  background: var(--el-fill-color);
}

.menu-search__item-icon {
  flex: none;
  margin-top: 4px;
  font-size: 16px;
  color: var(--el-text-color-secondary);
}

.menu-search__item-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;

  min-width: 0;
}

.menu-search__item-title {
  overflow: hidden;

  font-size: 14px;
  color: var(--el-text-color-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.menu-search__item-meta {
  overflow: hidden;
  display: flex;
  gap: 8px;

  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.menu-search__item-path {
  color: var(--el-text-color-placeholder);
}

.menu-search__item-title mark,
.menu-search__item-parent mark {
  font-weight: 600;
  color: var(--el-color-primary);
  background: transparent;
}

.menu-search__empty {
  padding: 28px 16px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.menu-search__footer {
  display: flex;
  gap: 16px;

  padding: 8px 12px;
  border-top: 1px solid var(--el-border-color-lighter);

  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.menu-search__hint {
  display: flex;
  gap: 4px;
  align-items: center;
}

.menu-search__hint kbd {
  padding: 1px 5px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;

  font-family: inherit;
  font-size: 11px;

  background: var(--el-fill-color-light);
}

.menu-search-enter-active,
.menu-search-leave-active {
  transition: opacity 0.15s ease;
}

.menu-search-enter-from,
.menu-search-leave-to {
  opacity: 0;
}
</style>
