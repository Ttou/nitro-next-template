/**
 * 路由实例与全局导航守卫
 *
 * 这里只注册登录、注册、错误页等静态路由；业务路由在拿到用户菜单后由
 * `useUserStore.getInfo` 动态生成。守卫负责登录态校验、路由注入与密码过期拦截。
 */

import { withQuery } from 'ufo'
import { createRouter, createWebHistory } from 'vue-router'
import { DefaultLayout } from '~web/layouts'
import { useUserStore } from '~web/store'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      component: () => import('~web/views/sys/login/index.vue'),
      meta: {
        title: '登录',
      },
    },
    {
      path: '/register',
      component: () => import('~web/views/sys/register/index.vue'),
      meta: {
        title: '注册账号',
      },
    },
    {
      path: '/activate',
      component: () => import('~web/views/sys/activate/index.vue'),
      meta: {
        title: '激活账号',
      },
    },
    {
      path: '/reset-password',
      component: () => import('~web/views/sys/reset-password/index.vue'),
      meta: {
        title: '重置密码',
      },
    },
    {
      path: '/change-expired-password',
      component: () => import('~web/views/sys/change-expired-password/index.vue'),
      meta: {
        title: '修改过期密码',
      },
    },
    {
      path: '/error',
      component: () => import('~web/views/sys/error/index.vue'),
      meta: {
        title: '错误',
      },
    },
    {
      // 个人中心与消息中心是登录后的公共页面，不参与菜单配置
      path: '/profile',
      component: DefaultLayout,
      children: [
        {
          path: '',
          component: () => import('~web/views/biz/profile/index.vue'),
          meta: {
            title: '个人中心',
          },
        },
      ],
    },
    {
      path: '/inbox',
      component: DefaultLayout,
      children: [
        {
          path: '',
          component: () => import('~web/views/biz/inbox/index.vue'),
          meta: {
            title: '消息中心',
          },
        },
      ],
    },
    {
      path: '/redirect',
      component: DefaultLayout,
      redirect: '/redirect/',
      children: [
        {
          path: '/redirect/:path(.*)',
          component: () => import('~web/views/sys/redirect/index.vue'),
        },
      ],
    },
    {
      // 动态路由注册前的兜底：深层链接首次解析必须有匹配项，否则开发期会打印路由匹配告警。
      // 这里用组件而不是重定向，导航守卫才能先拉取菜单并注册动态路由，再按原地址重试。
      path: '/:pathMatch(.*)*',
      component: () => import('~web/views/sys/error/index.vue'),
      meta: {
        hideInSidebar: true,
      },
    },
  ],
})

/**
 * 全局前置守卫
 *
 * 已登录：首次进入时拉取用户信息并注册动态路由（返回 `to.fullPath` 重新匹配），
 * 密码过期时强制停留在修改密码页；未登录：清空残留状态，白名单页面放行，
 * 其余带 `redirect` 参数跳转登录，登录成功后可回到原地址。
 */
router.beforeEach(async (to) => {
  const userStore = useUserStore()

  const { token, clear, infoRequested } = userStore

  if (token) {
    if (to.path === '/login') {
      return '/'
    }

    if (to.path === '/error') {
      return true
    }

    if (!infoRequested) {
      const routes = await userStore.getInfo()

      for (const route of routes) {
        router.addRoute(route)
      }

      if (userStore.passwordExpired && to.path !== '/change-expired-password') {
        return '/change-expired-password'
      }

      return to.fullPath
    }

    if (userStore.passwordExpired) {
      return to.path === '/change-expired-password'
        ? true
        : '/change-expired-password'
    }

    if (to.path === '/change-expired-password') {
      return '/'
    }

    return true
  }
  else {
    await clear()

    if ([
      '/login',
      '/register',
      '/activate',
      '/reset-password',
    ].includes(to.path)) {
      return true
    }
    return withQuery('/login', { redirect: to.path })
  }
})

/** 同步浏览器标题：`页面标题 - 应用名`，无页面标题时只显示应用名 */
router.afterEach((to) => {
  const appTitle = import.meta.env.VITE_APP_TITLE
  const pageTitle = typeof to.meta?.title === 'string'
    ? to.meta.title
    : ''

  document.title = pageTitle
    ? `${pageTitle} - ${appTitle}`
    : appTitle
})

export { router }
