import type { INestApplication } from '@nestjs/common'
import type { PluginOption } from 'vite'
import type { RequestAdapter } from 'vite-plugin-node'
import { resolve } from 'node:path'
import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'
import { ViteEjsPlugin } from 'vite-plugin-ejs'
import { VitePluginNode } from 'vite-plugin-node'
import { restoreViteDev, swaggerBrowserShim } from './build-plugins'

/** 开发期交给 Nest 的路径，其余请求继续走 Vite 前端 */
const SERVER_PATH = /^\/(?:api|openapi-json)(?:\/|$)/

/**
 * 开发期 Nest 适配器：只有 /api、/openapi-json 进入 Nest，
 * 静态资源与页面请求交回 Vite；文件变更后模块重新执行，旧应用在下次请求时关闭。
 */
function createNestAdapter(): RequestAdapter {
  let previous: INestApplication | undefined

  return async ({ app, req, res, next }) => {
    if (!SERVER_PATH.test(req.url ?? '')) {
      return next()
    }

    try {
      const nestApp = await (app as () => Promise<INestApplication>)()
      if (previous && previous !== nestApp) {
        await previous.close().catch(() => {})
      }
      previous = nestApp
      await nestApp.init()
      // NodeAdapter 的请求入口，内部会把 req/res 转成自己的请求类型
      nestApp.getHttpAdapter().getInstance().handle(req, res)
    }
    catch (error) {
      // 服务端初始化失败不拖垮 Vite，只让接口返回 500，前端页面仍可调试
      res.statusCode = 500
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ statusCode: 500, message: (error as Error).message }))
    }
  }
}

function createNodePlugins(): PluginOption[] {
  return [
    ...VitePluginNode({
      adapter: createNestAdapter(),
      appPath: './server/entry.ts',
      exportName: 'viteNodeApp',
      tsCompiler: 'vite',
    }),
    restoreViteDev(),
  ]
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.')
  const dirname = import.meta.dirname
  const plugins: PluginOption[] = [
    // 浏览器端只需 ApiProperty 的字段元数据，替换成轻量实现，避免把 Nest 打进前端包
    swaggerBrowserShim(),
    vue(),
    ViteEjsPlugin({
      title: env.VITE_APP_TITLE,
    }),
  ]

  if (mode === 'development') {
    plugins.push(...createNodePlugins())
  }

  return {
    resolve: {
      alias: [
        {
          find: '~web/',
          replacement: `${resolve(dirname, 'web')}/`,
        },
        {
          find: '~shared/',
          replacement: `${resolve(dirname, 'shared')}/`,
        },
        // 以下别名只在开发期服务端模块加载时用到，前端禁止引用（见 eslint 配置）
        {
          find: '~db/',
          replacement: `${resolve(dirname, 'db')}/`,
        },
        {
          find: '~nestjs-modules/',
          replacement: `${resolve(dirname, 'nestjs-modules')}/`,
        },
        {
          find: '~server/',
          replacement: `${resolve(dirname, 'server')}/`,
        },
      ],
    },
    publicDir: false,
    plugins,
    server: {
      port: 3000,
    },
    build: {
      outDir: './.web',
    },
  }
})
