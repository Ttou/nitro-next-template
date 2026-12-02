<script setup lang="ts">
/**
 * 默认布局
 *
 * 基于 plus-layout 组合顶栏、侧边栏、标签页与面包屑，并承载菜单搜索、锁屏、
 * 刷新/清除缓存等全局操作。keep-alive 的缓存名单在这里统一收集与同步。
 */
import type { PlusHeaderProps, PlusSidebarProps } from 'plus-pro-components'
import type { RouteRecordRaw } from 'vue-router'
import { Icon } from '@iconify/vue'
import { useFullscreen } from '@vueuse/core'
import { ElMessage, ElMessageBox } from 'element-plus'
import { cloneDeep, pick } from 'es-toolkit/compat'
import { storeToRefs } from 'pinia'
import { match } from 'ts-pattern'
import { joinURL } from 'ufo'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, unref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AppBreadcrumb, AppTabs, DarkToggle, HeaderMenu, NotificationBell, SettingDrawer, UpdatePassword, UpdateProfile } from '~web/components'
import { useKeepAliveStore, useSettingStore, useUserStore } from '~web/store'

interface SearchMenuItem {
  title: string
  path: string
  frameUrl?: string
  /** 父级菜单标题，用于面包屑式层级展示 */
  parents: string[]
}

interface FocusableInstance {
  focus: () => void
}

defineOptions({
  name: 'DefaultLayout',
})

/** 锁屏标记存于 sessionStorage，刷新页面后仍需解锁 */
const LOCK_SCREEN_KEY = 'lock-screen'

const appTitle = import.meta.env.VITE_APP_TITLE

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const keepAliveStore = useKeepAliveStore()
const settingStore = useSettingStore()
const { cachedViews } = storeToRefs(keepAliveStore)
const { showBreadcrumb, showTabs, fixedHeader, layout } = storeToRefs(settingStore)
const { isFullscreen, toggle: toggleFullscreen } = useFullscreen()

const plusLayoutRef = useTemplateRef('plusLayoutRef')
const updatePasswordRef = useTemplateRef('updatePasswordRef')
const updateProfileRef = useTemplateRef('updateProfileRef')
const settingDrawerRef = useTemplateRef('settingDrawerRef')
const searchInputRef = useTemplateRef<FocusableInstance>('searchInputRef')
const lockInputRef = useTemplateRef<FocusableInstance>('lockInputRef')

const searchVisible = ref(false)
const searchKeyword = ref('')
const lockVisible = ref(sessionStorage.getItem(LOCK_SCREEN_KEY) === '1')
const lockPassword = ref('')
const lockLoading = ref(false)

/** 收集菜单中开启缓存的页面组件名，keep-alive 的 include 只认组件 name */
function collectCachedNames(routes: RouteRecordRaw[], names: string[] = []) {
  for (const item of routes) {
    if (typeof item.name === 'string' && item.meta?.noCache === false) {
      names.push(item.name)
    }

    if (item.children) {
      collectCachedNames(item.children, names)
    }
  }

  return names
}

keepAliveStore.reset()
collectCachedNames(userStore.routes).forEach(name => keepAliveStore.addCachedView(name))

// 刷新当前页会先移除缓存，返回后需要重新纳入缓存
watch(() => route.name, (name) => {
  if (typeof name === 'string' && route.meta?.noCache === false) {
    keepAliveStore.addCachedView(name)
  }
})

const filteredRoutes = computed(() => filterRoutes(cloneDeep(userStore.routes)))

const roleText = computed(() => (userStore.user?.roleNames ?? []).join(' / '))
const deptText = computed(() => (userStore.user?.depts ?? []).map((dept: any) => dept.deptName).join(' / '))

/** 顶栏配置：标题、用户信息与下拉操作（改密、个人中心、锁屏） */
const headerProps = computed<PlusHeaderProps>(() => {
  return {
    title: appTitle,
    fixed: fixedHeader.value,
    userInfo: {
      // 退出登录会清空 user，此时布局可能仍会重算一次，需全程可选链
      username: userStore.user?.nickName ?? userStore.user?.userName ?? '',
      avatar: userStore.user?.avatar ?? undefined,
    },
    dropdownList: [
      {
        label: '修改密码',
        value: 'password',
      },
      {
        label: '个人中心',
        value: 'profile',
      },
      {
        label: '锁屏',
        value: 'lock',
      },
    ],
    onClickDropdownItem: (item: any) => {
      match(item.value as 'lock' | 'logout' | 'profile' | 'password')
        .with('logout', () => {
          ElMessageBox.confirm('确认退出登录？', {
            title: '提示',
            type: 'warning',
            beforeClose: (action, instance, done) => {
              match(action)
                .with('confirm', () => {
                  instance.confirmButtonLoading = true

                  userStore.logout().then(() => {
                    done()
                    instance.confirmButtonLoading = false
                    router.replace('/login')
                  })
                })
                .with('cancel', () => {
                  done()
                })
                .with('close', () => {
                  done()
                })
                .exhaustive()
            },
          })
            .then(() => {})
            .catch(() => {})
        })
        .with('lock', () => {
          lockScreen()
        })
        .with('profile', () => {
          updateProfileRef.value?.open()
        })
        .with('password', () => {
          updatePasswordRef.value?.open()
        })
        .exhaustive()
    },
  }
})

/** 侧边栏内部的 `ElMenu` 实例暴露了 `updateActiveIndex`，但 plus-pro-components 未在实例类型上声明 */
interface SidebarMenuInstance {
  updateActiveIndex: (index: string) => void
}

/** 侧边栏支持透传 `onClickMenuItem`，但未在 props 类型中声明 */
interface SidebarMenuItem {
  path: string
  meta?: { frameUrl?: string }
}

type SidebarProps = PlusSidebarProps & {
  onClickMenuItem: (item: SidebarMenuItem) => void
}

/**
 * 侧边栏配置
 *
 * 外链菜单不走 SPA 路由，直接在新标签页打开；展开折叠时手动同步一次选中项，
 * 因为 plus-layout 收起后不会自动刷新菜单高亮。
 */
const sidebarProps = computed<SidebarProps>(() => {
  return {
    routes: sidebarRoutes.value,
    defaultActive: route.path,
    onClickMenuItem: (item) => {
      const frameUrl = item.meta?.frameUrl

      // 外链菜单在新标签页打开，不进入 SPA 路由
      if (typeof frameUrl === 'string') {
        window.open(frameUrl, '_blank', 'noopener,noreferrer')
        return
      }

      router.push(item.path)
    },
    onToggleCollapse: (collapse: boolean) => {
      if (!collapse) {
        // 展开时需要更新打开的路由
        const sidebarMenu = plusLayoutRef.value?.plusSidebarInstance?.plusSidebarInstance as SidebarMenuInstance | undefined
        sidebarMenu?.updateActiveIndex(route.path)
      }
    },
  }
})

/**
 * 生成侧边栏菜单数据
 *
 * 递归过滤 `hideInSidebar` 的节点并拼接完整路径；`onlyShowChildren` 的包装路由
 * 会被替换为其唯一子节点，避免菜单里出现多一层无意义的目录。
 */
function filterRoutes(routes: RouteRecordRaw[], basePath = '/') {
  return routes
    .filter(v => v.meta?.hideInSidebar !== true)
    .map((v: any) => {
      if (v.children) {
        v.children = filterRoutes(v.children, v.path)

        if (v.meta?.onlyShowChildren) {
          return pick(v.children[0], ['path', 'meta', 'children'])
        }
      }
      v.path = joinURL(basePath, v.path)
      return pick(v, ['path', 'meta', 'children'])
    })
}

/** 递归收集可跳转的叶子菜单，同时记录父级标题用于层级展示 */
function collectSearchMenus(routes: RouteRecordRaw[], result: SearchMenuItem[] = [], parents: string[] = []) {
  for (const item of routes) {
    const meta = item.meta ?? {}
    const children = item.children?.filter(child => child.meta?.hideInSidebar !== true) ?? []

    if (children.length > 0) {
      const nextParents = typeof meta.title === 'string'
        ? [...parents, meta.title]
        : parents

      collectSearchMenus(children, result, nextParents)
      continue
    }

    if (typeof meta.title === 'string' && item.path) {
      result.push({
        title: meta.title,
        path: item.path,
        frameUrl: typeof meta.frameUrl === 'string'
          ? meta.frameUrl
          : undefined,
        parents,
      })
    }
  }

  return result
}

/** 混合布局下当前一级菜单路径 */
const activeTopPath = ref('')

/** 找到当前路由所属的一级菜单 */
function resolveTopPath(path: string) {
  return unref(filteredRoutes).find(item => path === item.path || path.startsWith(`${item.path}/`))?.path ?? ''
}

watch(() => route.path, (path) => {
  activeTopPath.value = resolveTopPath(path)
}, { immediate: true })

// 混合布局的侧边栏只展示当前一级菜单下的子菜单
const mixedSidebarRoutes = computed(() => {
  const top = unref(filteredRoutes).find(item => item.path === activeTopPath.value)

  return top?.children ?? []
})

const sidebarRoutes = computed(() => layout.value === 'mixed'
  ? mixedSidebarRoutes.value
  : unref(filteredRoutes))

/** 是否渲染侧边栏：顶部布局不渲染，混合布局仅在当前一级菜单存在子菜单时渲染 */
const hasSidebar = computed(() => {
  if (layout.value === 'top') {
    return false
  }

  if (layout.value === 'mixed') {
    return mixedSidebarRoutes.value.length > 0
  }

  return true
})

const headerActivePath = computed(() => layout.value === 'mixed'
  ? activeTopPath.value
  : route.path)

const searchResults = computed(() => {
  const keyword = searchKeyword.value.trim().toLowerCase()

  // 默认不展示结果，输入关键字后才开始搜索
  if (!keyword) {
    return []
  }

  return collectSearchMenus(unref(filteredRoutes)).filter((item) => {
    const hierarchy = [...item.parents, item.title].join(' / ').toLowerCase()

    return hierarchy.includes(keyword) || item.path.toLowerCase().includes(keyword)
  })
})

function openSearch() {
  searchKeyword.value = ''
  searchVisible.value = true
}

function openMenu(item: SearchMenuItem) {
  if (item.frameUrl) {
    window.open(item.frameUrl, '_blank', 'noopener,noreferrer')
    return
  }

  router.push(item.path)
}

function selectSearchItem(item: SearchMenuItem) {
  searchVisible.value = false
  openMenu(item)
}

/** 顶部 / 混合布局的头部菜单点击 */
function handleHeaderMenuSelect(path: string) {
  const leaf = collectSearchMenus(unref(filteredRoutes)).find(item => item.path === path)

  if (leaf) {
    openMenu(leaf)
    return
  }

  if (layout.value !== 'mixed') {
    return
  }

  // 混合布局点击一级目录：切换侧边栏并进入该目录首个页面
  const top = unref(filteredRoutes).find(item => item.path === path)

  if (!top) {
    return
  }

  activeTopPath.value = path

  if (route.path === path || route.path.startsWith(`${path}/`)) {
    return
  }

  const first = collectSearchMenus([top])[0]

  if (first) {
    openMenu(first)
  }
}

function handleSearchEnter() {
  const first = searchResults.value[0]

  if (first) {
    selectSearchItem(first)
  }
}

function handleShortcut(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    openSearch()
  }
}

/** 刷新当前页：先移除缓存，redirect 返回后由 watch 重新纳入 */
function refreshPage() {
  if (typeof route.name === 'string') {
    keepAliveStore.removeCachedView(route.name)
  }

  router.replace({ path: `/redirect${route.path}`, query: route.query })
}

/** 清除缓存：重置 keep-alive 缓存与锁屏标记后整页刷新 */
async function clearCache() {
  try {
    await ElMessageBox.confirm('确认清除页面缓存并刷新？', {
      title: '提示',
      type: 'warning',
    })
  }
  catch {
    return
  }

  keepAliveStore.reset()
  sessionStorage.removeItem(LOCK_SCREEN_KEY)
  window.location.reload()
}

function handleQuickCommand(command: 'refresh' | 'clear') {
  match(command)
    .with('refresh', () => {
      refreshPage()
    })
    .with('clear', () => {
      clearCache()
    })
    .exhaustive()
}

/**
 * 锁屏：只在 sessionStorage 打标记，刷新或切走再回来仍需输入密码；
 * 真正的鉴权在 `unlockScreen` 中由服务端校验。
 */
function lockScreen() {
  sessionStorage.setItem(LOCK_SCREEN_KEY, '1')
  lockPassword.value = ''
  lockVisible.value = true
  nextTick(() => lockInputRef.value?.focus())
}

/** 用登录密码向服务端校验以解除锁屏，失败时保持锁定 */
async function unlockScreen() {
  if (!lockPassword.value) {
    ElMessage.warning('请输入登录密码')
    return
  }

  try {
    lockLoading.value = true

    await Apis.CurrentUser.verifyPassword({
      data: { password: lockPassword.value },
    })

    sessionStorage.removeItem(LOCK_SCREEN_KEY)
    lockVisible.value = false
    lockPassword.value = ''
    ElMessage.success('解锁成功')
  }
  catch {
    // 错误提示由请求拦截器统一处理
  }
  finally {
    lockLoading.value = false
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleShortcut)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleShortcut)
})
</script>

<template>
  <plus-layout
    ref="plusLayoutRef"
    :header-props="headerProps"
    :sidebar-props="sidebarProps"
    :has-sidebar="hasSidebar"
    :has-breadcrumb="false"
  >
    <template v-if="layout !== 'side'" #header-left>
      <div class="header-left">
        <h2 class="header-left__title">
          {{ appTitle }}
        </h2>
        <HeaderMenu
          class="header-left__menu"
          :routes="filteredRoutes"
          :active-path="headerActivePath"
          :flat="layout === 'mixed'"
          @select="handleHeaderMenuSelect"
        />
      </div>
    </template>
    <template #header-right>
      <div class="header-actions">
        <div v-if="roleText || deptText" class="header-actions__identity">
          <span v-if="roleText">{{ roleText }}</span>
          <span v-if="deptText" class="header-actions__dept">{{ deptText }}</span>
        </div>
        <el-tooltip content="菜单搜索（Ctrl / ⌘ + K）" placement="bottom">
          <el-button text circle @click="openSearch">
            <Icon icon="ep:search" />
          </el-button>
        </el-tooltip>
        <el-dropdown trigger="click" @command="handleQuickCommand">
          <el-button text circle>
            <Icon icon="ep:refresh" />
          </el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="refresh">
                刷新当前页
              </el-dropdown-item>
              <el-dropdown-item command="clear">
                清除缓存并刷新
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-tooltip :content="isFullscreen ? '退出全屏' : '全屏'" placement="bottom">
          <el-button text circle @click="toggleFullscreen">
            <Icon :icon="isFullscreen ? 'ep:aim' : 'ep:full-screen'" />
          </el-button>
        </el-tooltip>
        <DarkToggle />
        <NotificationBell />
        <el-tooltip content="偏好设置" placement="bottom">
          <el-button text circle @click="settingDrawerRef?.open()">
            <Icon icon="ep:setting" />
          </el-button>
        </el-tooltip>
        <UpdatePassword ref="updatePasswordRef" />
        <UpdateProfile ref="updateProfileRef" />
      </div>
    </template>
    <template #layout-extra>
      <AppBreadcrumb v-if="showBreadcrumb" />
      <AppTabs v-if="showTabs" />
    </template>
    <router-view v-slot="{ Component, route: routeItem }">
      <transition name="fade-slide" mode="out-in" appear>
        <keep-alive :include="cachedViews">
          <component :is="Component" :key="routeItem.path" />
        </keep-alive>
      </transition>
    </router-view>
  </plus-layout>

  <SettingDrawer ref="settingDrawerRef" />

  <el-dialog
    v-model="searchVisible"
    title="菜单搜索"
    width="520px"
    append-to-body
    class="search-dialog"
    @opened="searchInputRef?.focus()"
  >
    <el-input
      ref="searchInputRef"
      v-model="searchKeyword"
      size="large"
      placeholder="输入菜单名称或路径"
      clearable
      @keyup.enter="handleSearchEnter"
    >
      <template #prefix>
        <Icon icon="ep:search" />
      </template>
    </el-input>
    <el-scrollbar max-height="360px" class="search-dialog__result">
      <div v-if="!searchKeyword.trim()" class="search-dialog__empty">
        输入关键字搜索菜单
      </div>
      <div v-else-if="searchResults.length === 0" class="search-dialog__empty">
        没有匹配的菜单
      </div>
      <div
        v-for="item in searchResults"
        :key="item.path"
        class="search-dialog__item"
        @click="selectSearchItem(item)"
      >
        <Icon :icon="item.frameUrl ? 'ep:link' : 'ep:document'" class="search-dialog__icon" />
        <div class="search-dialog__body">
          <div class="search-dialog__breadcrumb">
            <template v-for="parent in item.parents" :key="parent">
              <span class="search-dialog__parent">{{ parent }}</span>
              <span class="search-dialog__separator">/</span>
            </template>
            <span class="search-dialog__title">{{ item.title }}</span>
          </div>
          <span class="search-dialog__path">{{ item.path }}</span>
        </div>
      </div>
    </el-scrollbar>
  </el-dialog>

  <el-dialog
    v-model="lockVisible"
    fullscreen
    append-to-body
    :show-close="false"
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    class="lock-dialog"
  >
    <div class="lock-screen">
      <div class="lock-screen__panel">
        <Icon icon="ep:lock" class="lock-screen__icon" />
        <h2 class="lock-screen__title">
          {{ userStore.user?.nickName || userStore.user?.userName }}
        </h2>
        <p class="lock-screen__tip">
          已锁定，请输入登录密码解锁
        </p>
        <el-input
          ref="lockInputRef"
          v-model="lockPassword"
          type="password"
          size="large"
          show-password
          placeholder="请输入登录密码"
          @keyup.enter="unlockScreen"
        />
        <el-button
          type="primary"
          size="large"
          class="lock-screen__button"
          :loading="lockLoading"
          @click="unlockScreen"
        >
          解锁
        </el-button>
      </div>
    </div>
  </el-dialog>
</template>

<style scoped>
.header-left {
  display: flex;
  gap: 16px;
  align-items: center;

  min-width: 0;
  height: 100%;
}

.header-left__title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  white-space: nowrap;
}

.header-left__menu {
  flex: 1;
  min-width: 0;
  height: 100%;
}

.header-actions {
  display: flex;
  gap: 4px;
  align-items: center;
  margin-right: 12px;
}

.header-actions__identity {
  display: flex;
  gap: 8px;
  align-items: center;

  margin-right: 8px;

  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.header-actions__dept {
  padding-left: 8px;
  border-left: 1px solid var(--el-border-color);
}

.search-dialog__result {
  margin-top: 12px;
}

.search-dialog__empty {
  padding: 24px 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.search-dialog__item {
  cursor: pointer;

  display: flex;
  gap: 8px;
  align-items: flex-start;

  padding: 10px 12px;
  border-radius: 6px;
}

.search-dialog__item:hover {
  background: var(--el-fill-color-light);
}

.search-dialog__icon {
  margin-top: 3px;
  color: var(--el-text-color-secondary);
}

.search-dialog__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;

  min-width: 0;
}

.search-dialog__breadcrumb {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;

  font-size: 14px;
}

.search-dialog__parent,
.search-dialog__separator {
  color: var(--el-text-color-secondary);
}

.search-dialog__title {
  font-weight: 500;
}

.search-dialog__path {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.lock-screen {
  display: flex;
  align-items: center;
  justify-content: center;

  width: 100%;
  height: 100%;
}

.lock-screen__panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: center;

  width: 320px;
}

.lock-screen__icon {
  font-size: 42px;
  color: var(--el-color-primary);
}

.lock-screen__title {
  margin: 0;
  font-size: 20px;
}

.lock-screen__tip {
  margin: 0 0 4px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.lock-screen__button {
  width: 100%;
}
</style>

<style>
/* 锁屏对话框通过 teleport 挂载到 body，需使用全局样式覆盖 Element Plus 默认内边距与头部 */
.lock-dialog.el-dialog,
.lock-dialog .el-dialog {
  overflow: hidden;
  padding: 0;
}

.lock-dialog .el-dialog__header {
  display: none;
}

.lock-dialog .el-dialog__body {
  display: flex;
  align-items: center;
  justify-content: center;

  height: 100vh;
  padding: 0;
}
</style>
