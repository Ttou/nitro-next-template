import type { Plugin } from 'vite'
import { copyFile, cp, mkdir, readdir, rm, stat } from 'node:fs/promises'
import { isAbsolute, dirname as pathDirname, resolve } from 'node:path'
import { defineConfig } from 'vite'
import { VitePluginNode } from 'vite-plugin-node'

const dirname = import.meta.dirname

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

/**
 * 原生模块无法内联进单文件产物：把 @napi-rs/canvas 及其平台二进制复制到 .server/node_modules。
 *
 * pnpm 把平台包链接在 .pnpm 目录下，这里按目录名匹配后解引用复制；
 * 非 pnpm 安装（顶层 node_modules）时回退为复制整个 @napi-rs 目录。
 */
function copyNativeModules(): Plugin {
  return {
    name: 'copy-native-modules',
    async closeBundle() {
      const targetDir = resolve(dirname, '.server/node_modules/@napi-rs')
      const pnpmDir = resolve(dirname, 'node_modules/.pnpm')

      const copyPackage = async (sourceDir: string) => {
        const name = sourceDir.split('/').pop()!
        const dest = resolve(targetDir, name)
        await rm(dest, { recursive: true, force: true })
        await cp(sourceDir, dest, { recursive: true, dereference: true, force: true })
      }

      const copyFromPnpm = async () => {
        const entries = await readdir(pnpmDir)
        const canvasEntries = entries.filter(name =>
          name.startsWith('@napi-rs+canvas@') || name.startsWith('@napi-rs+canvas-'),
        )

        for (const entry of canvasEntries) {
          const packageDir = resolve(pnpmDir, entry, 'node_modules/@napi-rs')
          for (const name of await readdir(packageDir)) {
            await copyPackage(resolve(packageDir, name))
          }
        }
      }

      try {
        await copyFromPnpm()
      }
      catch {
        const fallback = resolve(dirname, 'node_modules/@napi-rs')
        await cp(fallback, targetDir, { recursive: true, dereference: true, force: true })
      }
    },
  }
}

export default defineConfig({
  publicDir: false,
  resolve: {
    alias: [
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
      {
        find: '~shared/',
        replacement: `${resolve(dirname, 'shared')}/`,
      },
    ],
  },
  oxc: {
    // Nest 依赖 legacy 装饰器与 design:* 元数据做依赖注入
    decorator: {
      legacy: true,
      emitDecoratorMetadata: true,
    },
  },
  ssr: {
    // 依赖全部内联进 index.mjs；原生模块保留外部依赖，由 copyNativeModules 复制
    noExternal: true,
    external: ['@napi-rs/canvas', 'msgpackr-extract'],
  },
  build: {
    outDir: './.server',
    emptyOutDir: true,
    minify: false,
    rolldownOptions: {
      output: {
        entryFileNames: 'index.mjs',
      },
    },
  },
  plugins: [
    ...VitePluginNode({
      adapter: 'nest',
      appPath: './server/entry.ts',
      exportName: 'viteNodeApp',
      tsCompiler: 'vite',
      outputFormat: 'es',
    }),
    copyDeployFiles([
      'resource/.env.deploy',
      'resource/package.json',
      // 邮件模板按目录整体复制到 .server/mail
      'resource/mail',
      // 密钥按目录整体复制到 .server/secrets
      'resource/secrets',
    ]),
    copyNativeModules(),
  ],
})
