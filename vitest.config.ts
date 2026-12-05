import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

const dirname = import.meta.dirname

/** 单测运行在 node 环境；别名与 nitro / vite 保持一致 */
export default defineConfig({
  resolve: {
    alias: {
      '~db': resolve(dirname, 'db'),
      '~server': resolve(dirname, 'server'),
      '~shared': resolve(dirname, 'shared'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // 组件模块会在导入期读取 APP_ENV，测试固定为 dev，避免误触生产校验
    env: {
      APP_ENV: 'dev',
    },
  },
})
