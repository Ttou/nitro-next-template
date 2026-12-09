import type { Plugin } from 'vite'
import { copyFile, cp, mkdir, rm, stat } from 'node:fs/promises'
import { isAbsolute, dirname as pathDirname, resolve } from 'node:path'

const rootDir = resolve(import.meta.dirname, '..')

/** 源路径（相对项目根），或 [源路径, 目标路径（相对 dist-ssr）] */
type DeployPath = string | [source: string, target: string]

/** resource/ 下的内容按相对路径落到产物根（目录保持目录），其余路径按原结构镜像到 dist-ssr/ */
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
 * 复制部署所需的文件或目录到 dist-ssr/。
 * 目录递归复制（源为 pnpm 符号链接时解引用，保证产物可独立运行），复制前清空旧目标目录。
 * 源不存在时告警跳过：密钥由 pnpm gen:secrets 生成，未准备时让服务启动给出明确报错。
 */
export function copyDeployFiles(paths: DeployPath[]): Plugin {
  return {
    name: 'copy-deploy-files',
    async closeBundle() {
      const outDir = resolve(rootDir, 'dist-ssr')
      await mkdir(outDir, { recursive: true })

      for (const entry of paths) {
        const [source, target] = resolveDeployPath(entry)

        if (isAbsolute(target) || target === '..' || target.startsWith('../')) {
          throw new Error(`[copy-deploy-files] 目标路径必须位于 dist-ssr/ 内：${target}`)
        }

        const src = resolve(rootDir, source)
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
