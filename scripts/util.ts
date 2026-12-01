import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * 脚本通用工具：解析仓库根目录下的路径、按需创建目录。
 */
const __dirname = dirname(fileURLToPath(import.meta.url))

/** 相对路径以上级目录（仓库根）为基准解析为绝对路径 */
export const resolve = (path: string) => join(__dirname, '..', path)

/** 目录不存在时递归创建，父级缺失也能一次建好 */
export function ensureDirectoryExists(dirPath: string) {
  if (!existsSync(dirPath)) {
    mkdirSync(dirPath, { recursive: true })
  }
}
