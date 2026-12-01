<script setup lang="ts">
/**
 * 多标签页
 *
 * 以 `route.path` 为 key 记录访问过的页面，支持切换、关闭、刷新当前、
 * 关闭其它/全部；关闭与刷新时同步维护 keep-alive 缓存，避免内存滞留。
 */
import type { TabPaneName } from 'element-plus'
import type { RouteLocationNormalizedLoadedGeneric } from 'vue-router'
import { Icon } from '@iconify/vue'
import { cloneDeep } from 'es-toolkit/compat'
import { match } from 'ts-pattern'
import { computed, ref, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useKeepAliveStore, useUserStore } from '~web/store'

defineOptions({
  name: 'AppTabs',
})

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const keepAliveStore = useKeepAliveStore()

/** 已打开的标签页，值为路由快照，保证标签标题等不随当前路由变化 */
const originalTabs = ref<Map<string, RouteLocationNormalizedLoadedGeneric>>(new Map())
const rendererTabs = computed(() => [
  ...originalTabs.value.values(),
])
const activeTab = computed(() => originalTabs.value.get(route.path)!)

/** 关闭标签页时同步移除页面缓存，避免 keep-alive 长期持有已关闭页面 */
function removeCache(tab?: RouteLocationNormalizedLoadedGeneric) {
  if (typeof tab?.name === 'string') {
    keepAliveStore.removeCachedView(tab.name)
  }
}

function handleChangeTab(path: TabPaneName) {
  router.push(path as string)
}

/**
 * 关闭标签页并跳到剩余最后一个；关闭最后一页时回到首页，
 * 若当前已在首页则借 /redirect 强制重新渲染。
 */
function handleCloseTab(name: TabPaneName) {
  removeCache(originalTabs.value.get(name as string))
  originalTabs.value.delete(name as string)

  if (originalTabs.value.size > 0) {
    const lastPath = [
      ...originalTabs.value.keys(),
    ].pop()
    router.push(lastPath!)
  }
  else {
    if (route.path === userStore.homePath) {
      router.replace({ path: `/redirect${userStore.homePath}` })
    }
    else {
      router.replace(userStore.homePath)
    }
  }
}

/** 标签页右上角的下拉命令：刷新当前 / 关闭其它 / 关闭全部 */
function handleCommand(command: 'refresh-self' | 'close-other' | 'close-all') {
  match(command)
    .with('refresh-self', () => {
      // 先清掉当前页缓存，redirect 返回后由布局重新纳入缓存，实现真正的重新渲染
      if (typeof route.name === 'string') {
        keepAliveStore.removeCachedView(route.name)
      }

      router.replace({ path: `/redirect${route.path}`, query: route.query ?? {} })
    })
    .with('close-other', () => {
      [
        ...originalTabs.value.entries(),
      ].forEach(([path, tab]) => {
        if (path !== route.path) {
          removeCache(tab)
          originalTabs.value.delete(path)
        }
      })
    })
    .with('close-all', () => {
      [
        ...originalTabs.value.values(),
      ].forEach(removeCache)
      originalTabs.value.clear()
      router.replace(userStore.homePath)
    })
    .exhaustive()
}

// 记录每次导航到的页面；/redirect 是刷新中转页，不应生成标签
watchEffect(() => {
  if (!route.path.includes('/redirect')) {
    originalTabs.value.set(route.path, cloneDeep(route))
  }
})
</script>

<template>
  <div class="appTabs">
    <el-tabs class="tabs" :model-value="activeTab?.path" type="card" editable @tab-change="handleChangeTab" @tab-remove="handleCloseTab">
      <el-tab-pane v-for="item in rendererTabs" :key="item.path" :label="item.meta?.title" :name="item.path" />
      <template #add-icon>
        <el-dropdown trigger="click" @command="handleCommand">
          <Icon icon="ep:arrow-down" style="outline: none;" />
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="refresh-self">
                {{ '刷新当前' }}
              </el-dropdown-item>
              <el-dropdown-item command="close-other">
                {{ '关闭其它' }}
              </el-dropdown-item>
              <el-dropdown-item command="close-all">
                {{ '关闭全部' }}
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </template>
    </el-tabs>
  </div>
</template>

<style scoped>
.appTabs  {
  padding: 20px 20px 0;
}

.tabs {
  --el-tabs-header-height: 36px;
}

.tabs :deep(.el-tabs__header) {
  margin-bottom: 0;
}
</style>
