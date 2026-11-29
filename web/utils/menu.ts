import { Icon } from '@iconify/vue'
import { pascalCase } from 'es-toolkit'
import { defineComponent, h } from 'vue'
import { MenuTypeEnum, YesOrNoEnum } from '~shared/enums'
import IframeView from '~web/components/IframeView/IframeView.vue'
import { DefaultLayout } from '~web/layouts'

const routeComponents = import.meta.glob(`../views/**/index.{jsx,tsx,vue}`)
function loadComponent(component: string) {
  return ['vue']
    .map(v => routeComponents[`../views/biz/${component}/index.${v}`])
    .find(v => !!v)
}

/** 外链地址取「跳转地址」，兼容把完整 URL 写在「组件路径」的配置 */
function resolveFrameUrl(menu: any): string | undefined {
  return [menu.redirect, menu.component].find(
    (value): value is string => typeof value === 'string' && /^https?:\/\//.test(value),
  )
}

/** 为每个外链菜单生成独立命名的组件，keep-alive 才能按路由分别缓存 */
function createIframePage(name: string, src: string) {
  return defineComponent({
    name,
    setup: () => () => h(IframeView, { src }),
  })
}

export async function createMenus(menus: any[]) {
  const res: any[] = []

  for (const menu of menus) {
    const temp = { ...menu }
    const isFrame = menu.isFrame === YesOrNoEnum.YES
    const frameUrl = isFrame
      ? resolveFrameUrl(menu)
      : undefined

    temp.meta = {
      hideInSidebar: temp.isVisible === YesOrNoEnum.NO,
      title: temp.menuName,
      icon: temp.icon
        ? () => h(Icon, { icon: temp.icon })
        : null,
    }
    temp.name = pascalCase(menu.menuKey)

    if (isFrame) {
      // 外链地址供侧边栏新标签打开，保留 redirect 会被 vue-router 当成路由跳转
      delete temp.redirect

      if (frameUrl) {
        temp.meta.frameUrl = frameUrl
      }
    }

    if (menu.parentId === null) {
      temp.component = DefaultLayout

      // 顶层页面菜单（如仪表盘）：布局路由内嵌一个空路径子路由渲染页面
      if (menu.menuType === MenuTypeEnum.MENU && (isFrame ? frameUrl : menu.component)) {
        const component = isFrame
          ? createIframePage(temp.name, frameUrl!)
          : loadComponent(menu.component)

        if (component) {
          if (!isFrame) {
            const module: any = await component()

            module.default.name = temp.name
          }

          temp.meta.onlyShowChildren = true
          temp.children = [
            {
              path: '',
              name: temp.name,
              component,
              meta: {
                ...temp.meta,
                noCache: temp.isCache !== YesOrNoEnum.YES,
              },
            },
          ]
          delete temp.name
          // 包装路由与子路由标题相同，面包屑中只保留子路由，避免重复
          temp.meta.hideInBreadcrumb = true
        }
        else {
          console.warn('配置的页面不存在：', menu.component)
        }
      }
      else if (isFrame) {
        console.warn('外链菜单缺少有效的跳转地址：', menu.menuKey)
      }
    }
    else if (isFrame) {
      if (frameUrl) {
        temp.component = createIframePage(temp.name, frameUrl)
        temp.meta.noCache = temp.isCache !== YesOrNoEnum.YES
      }
      else {
        console.warn('外链菜单缺少有效的跳转地址：', menu.menuKey)
      }
    }
    else if (menu.component === null) {
      // 新的 vue-router 已经不需要设置二级菜单的组件了
    }
    else {
      const component = loadComponent(menu.component)!

      if (component) {
        const module: any = await component()

        temp.component = component
        temp.meta.noCache = temp.isCache !== YesOrNoEnum.YES

        // 设置异步组件名称以支持缓存
        module.default.name = temp.name
      }
      else {
        console.warn('配置的页面不存在：', menu.component)
      }
    }

    if (menu.children) {
      temp.children = await createMenus(menu.children)
    }

    res.push(temp)
  }

  return res
}
