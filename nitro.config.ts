import type { Plugin } from 'rolldown'
import { copyFile, cp, mkdir, rm, stat } from 'node:fs/promises'
import { isAbsolute, dirname as pathDirname, resolve } from 'node:path'
import process from 'node:process'
import { defineConfig } from 'nitro'
import openAPISchemas from 'nitro-openapi-schemas'

const dirname = import.meta.dirname

/** 接口文档只在开发态生成：生产不暴露文档，也避免把 Nest 兜底入口打进文档模块 */
const isDev = process.env.APP_ENV === 'dev'

/** dev 专属的接口文档模块配置 */
const docsConfig = isDev
  ? {
      modules: [openAPISchemas],
      openAPISchemas: {
        info: {
          title: 'Nitro Template',
          description: 'Nitro 模板接口文档',
          version: '1.0',
        },
        scalar: false,
      },
    }
  : {}

/** 源路径（相对项目根），或 [源路径, 目标路径（相对 .server）] */
type DeployPath = string | [source: string, target: string]

/** resource/ 下的内容按相对路径落到产物根（目录保持目录），其余路径按原结构镜像到 .server/ */
function defaultTarget(source: string): string {
  return source.startsWith('resource/')
    ? source.slice('resource/'.length)
    : source
}

function resolveDeployPath(entry: DeployPath): [source: string, target: string] {
  if (typeof entry === 'string') {
    return [
      entry,
      defaultTarget(entry),
    ]
  }
  return entry
}

/**
 * 复制部署所需的文件或目录到 .server/。
 * 目录递归复制（源为 pnpm 符号链接时解引用，保证产物可独立运行），复制前清空旧目标目录。
 * 源不存在时告警跳过：密钥由 pnpm gen:secrets 生成，未准备时让服务启动给出明确报错。
 */
function copyDeployFiles(paths: DeployPath[]): Plugin {
  return {
    name: 'copy-deploy-files',
    async closeBundle() {
      const outDir = resolve(dirname, '.server')
      await mkdir(outDir, { recursive: true })

      for (const entry of paths) {
        const [source, target] = resolveDeployPath(entry)

        if (isAbsolute(target) || target === '..' || target.startsWith('../')) {
          throw new Error(`[copy-deploy-files] 目标路径必须位于 .server/ 内：${target}`)
        }

        const src = resolve(dirname, source)
        const dest = resolve(outDir, target)

        let isDir: boolean
        try {
          isDir = (await stat(src)).isDirectory()
        }
        catch (err) {
          if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
            console.warn(`[copy-deploy-files] 跳过不存在的路径：${source}`)
            continue
          }
          throw err
        }

        await mkdir(pathDirname(dest), { recursive: true })
        if (isDir) {
          await rm(dest, { recursive: true, force: true })
          await cp(src, dest, { recursive: true, dereference: true, force: true })
        }
        else {
          await copyFile(src, dest)
        }
      }
    },
  }
}

export default defineConfig({
  serverDir: './server',
  // server/modules 是应用自定义模块目录，避免被 Nitro 当作 Nitro modules 扫描并执行
  ignore: ['modules/**', 'server/modules/**'],
  // h3 文件路由的 OpenAPI 由 validate/meta 生成，输出到 /_openapi.json
  ...docsConfig,
  alias: {
    '~db': resolve(dirname, 'db'),
    '~server': resolve(dirname, 'server'),
    '~shared': resolve(dirname, 'shared'),
    '~nestjs-modules': resolve(dirname, 'nestjs-modules'),
  },
  output: {
    dir: './.server',
    serverDir: './.server',
  },
  // 统一错误响应体 { status, message }，与 Nest DefaultFilter 契约一致
  errorHandler: './server/error.ts',
  $development: {
    serverEntry: false,
    routes: {
      // openapi-json 由 h3 合并双源文档；openapi-legacy-json 是 Nest 旧文档的内部来源
      '/:path(api|openapi-json|openapi-legacy-json)/**': {
        handler: './server/entry.ts',
        format: 'node',
      },
    },
  },
  $production: {
    // 前端静态资源由 build:web 独立产出，服务端构建不再打包
    noPublicDir: true,
    renderer: false,
    serverEntry: {
      handler: './server/entry.ts',
      format: 'node',
    },
    traceDeps: ['reflect-metadata', 'tslib'],
    // NestJS 依赖 legacy 装饰器与 design:* 元数据做依赖注入，需显式交给 Oxc 处理
    rolldownConfig: {
      plugins: [
        copyDeployFiles([
          'resource/.env.deploy',
          'resource/package.json',
          // 运行时 c12 从进程工作目录读取，容器 cwd=/app
          '.config.prod.yaml',
          // 邮件模板按目录整体复制到 .server/mail
          'resource/mail',
          // 密钥按目录整体复制到 .server/secrets
          'resource/secrets',
        ]),
      ],
      transform: {
        decorator: {
          legacy: true,
          emitDecoratorMetadata: true,
        },
      },
    },
  },
})
