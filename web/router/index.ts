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
  ],
})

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
