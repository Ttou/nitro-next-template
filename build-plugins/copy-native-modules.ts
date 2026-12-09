import type { Plugin } from 'vite'
import { cp, readdir, rm } from 'node:fs/promises'
import { resolve } from 'node:path'

const rootDir = resolve(import.meta.dirname, '..')

/**
 * 原生模块无法内联进单文件产物：把 @napi-rs/canvas 及其平台二进制复制到 dist-ssr/node_modules。
 *
 * pnpm 把平台包链接在 .pnpm 目录下，这里按目录名匹配后解引用复制；
 * 非 pnpm 安装（顶层 node_modules）时回退为复制整个 @napi-rs 目录。
 */
export function copyNativeModules(): Plugin {
  return {
    name: 'copy-native-modules',
    async closeBundle() {
      const targetDir = resolve(rootDir, 'dist-ssr/node_modules/@napi-rs')
      const pnpmDir = resolve(rootDir, 'node_modules/.pnpm')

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
        const fallback = resolve(rootDir, 'node_modules/@napi-rs')
        await cp(fallback, targetDir, { recursive: true, dereference: true, force: true })
      }
    },
  }
}
