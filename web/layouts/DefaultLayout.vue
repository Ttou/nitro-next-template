<script setup lang="ts">
import type { PlusHeaderProps, PlusSidebarProps } from 'plus-pro-components'
import type { RouteRecordRaw } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { cloneDeep, pick } from 'es-toolkit/compat'
import { storeToRefs } from 'pinia'
import { match } from 'ts-pattern'
import { joinURL } from 'ufo'
import { computed, unref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AppTabs, DarkToggle, UpdatePassword, UpdateProfile } from '~web/components'
import { useKeepAliveStore, useUserStore } from '~web/store'

defineOptions({
  name: 'DefaultLayout',
})

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const keepAliveStore = useKeepAliveStore()
const { cachedViews } = storeToRefs(keepAliveStore)

const plusLayoutRef = useTemplateRef('plusLayoutRef')
const updatePasswordRef = useTemplateRef('updatePasswordRef')
const updateProfileRef = useTemplateRef('updateProfileRef')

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

const headerProps = computed<PlusHeaderProps>(() => {
  return {
    title: '后台管理',
    userInfo: {
      username: userStore.user?.nickName ?? userStore.user.userName,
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
    ],
    onClickDropdownItem: (item: any) => {
      match(item.value as 'logout' | 'profile' | 'password')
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

const sidebarProps = computed<SidebarProps>(() => {
  return {
    routes: unref(filteredRoutes),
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
</script>

<template>
  <plus-layout
    ref="plusLayoutRef"
    :header-props="headerProps"
    :sidebar-props="sidebarProps"
    :has-breadcrumb="false"
  >
    <template #header-right>
      <div style="margin-right: 12px;">
        <el-space>
          <DarkToggle />
        </el-space>
        <UpdatePassword ref="updatePasswordRef" />
        <UpdateProfile ref="updateProfileRef" />
      </div>
    </template>
    <template #layout-extra>
      <AppTabs />
    </template>
    <router-view v-slot="{ Component, route: routeItem }">
      <transition name="fade-slide" mode="out-in" appear>
        <keep-alive :include="cachedViews">
          <component :is="Component" :key="routeItem.path" />
        </keep-alive>
      </transition>
    </router-view>
  </plus-layout>
</template>
