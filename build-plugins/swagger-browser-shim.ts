import type { Plugin } from 'vite'
import { resolve } from 'node:path'

const rootDir = resolve(import.meta.dirname, '..')

/**
 * 浏览器端 `@nestjs/swagger` 轻量实现。
 *
 * 共享 DTO 只用 ApiProperty 标注字段，服务端据此生成 OpenAPI；
 * 前端只需保留字段名元数据（供表单规则枚举），避免把 Nest 运行时打进前端包。
 */
export function swaggerBrowserShim(): Plugin {
  return {
    name: 'swagger-browser-shim',
    enforce: 'pre',
    applyToEnvironment: environment => environment.name === 'client',
    resolveId(id) {
      if (id === '@nestjs/swagger') {
        return resolve(rootDir, 'web/shims/swagger.ts')
      }
      return undefined
    },
  }
}
