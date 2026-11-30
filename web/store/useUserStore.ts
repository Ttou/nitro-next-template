import type { RouteRecordRaw } from 'vue-router'
import type { LoginReqDto } from '~web/apis/globals'
import { uniqBy } from 'es-toolkit'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { MenuTypeEnum } from '~shared/enums'

import { createMenus, encryptPassword, listToTree } from '~web/utils'

export const useUserStore = defineStore(
  'user',
  () => {
    const user = ref()
    const token = ref('')
    const routes = ref<RouteRecordRaw[]>([])
    const permissions = ref<string[]>([])
    const infoRequested = ref(false)
    const homePath = ref<string>('')
    const passwordExpired = ref(false)

    function setToken(value: string) {
      token.value = value
    }

    async function login(data: LoginReqDto) {
      const result = await Apis.Auth.login({
        data: {
          ...data,
          password: await encryptPassword(data.password),
        },
      })

      setToken(result)
    }

    async function logout() {
      await Apis.Auth.logout()

      await clear()
    }

    async function getInfo() {
      const result = await Apis.CurrentUser.getInfo()

      const { roles, ...restInfo } = result

      const total = uniqBy(roles.map(role => role.menus).flat(1), menu => menu.id)
      const _menus = total
        .filter(menu => menu.menuType !== MenuTypeEnum.BUTTON)
        .sort((a, b) => a.orderNum - b.orderNum)
      const _permissions = total.filter(menu => menu.menuType === MenuTypeEnum.BUTTON).map(menu => menu.menuKey)

      permissions.value = _permissions
      passwordExpired.value = Boolean(result.passwordExpired)

      const menus = await createMenus(listToTree(_menus))

      // 首页地址默认取菜单第一个
      homePath.value = menus[0].redirect || menus[0].path

      menus.push(
        {
          path: '/',
          redirect: homePath.value,
          meta: { hideInSidebar: true },
        },
        {
          path: '/:pathMatch(.*)*',
          meta: { hideInSidebar: true },
          redirect: {
            path: '/error',
            query: { status: 404 },
          },
        },
      )

      routes.value = menus
      infoRequested.value = true
      user.value = {
        ...restInfo,
        // 头部展示当前角色，部门直接来自接口返回的 depts
        roleNames: roles.map(role => role.roleName),
      }

      return menus
    }

    async function clear() {
      token.value = ''
      user.value = undefined
      routes.value = []
      permissions.value = []
      infoRequested.value = false
      homePath.value = ''
      passwordExpired.value = false
    }

    // 续期发生在任意标签页时，其他标签页同步最新令牌，避免旧令牌被服务端作废后整页登出
    window.addEventListener('storage', (event) => {
      if (event.key !== 'user' || !event.newValue) {
        return
      }

      try {
        const persisted = JSON.parse(event.newValue)

        if (typeof persisted.token === 'string' && persisted.token) {
          setToken(persisted.token)
        }
      }
      catch {}
    })

    return {
      user,
      token,
      routes,
      permissions,
      infoRequested,
      homePath,
      passwordExpired,
      setToken,
      login,
      logout,
      clear,
      getInfo,
    }
  },
  {
    persist: {
      pick: ['token', 'permissions'],
    },
  },
)
