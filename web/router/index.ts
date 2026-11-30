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
      path: '/reset-password',
      component: () => import('~web/views/sys/reset-password/index.vue'),
      meta: {
        title: '重置密码',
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

    if (infoRequested) {
      return true
    }

    const routes = await userStore.getInfo()

    for (const route of routes) {
      router.addRoute(route)
    }

    return to.fullPath
  }
  else {
    await clear()

    if (to.path === '/login' || to.path === '/reset-password') {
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
