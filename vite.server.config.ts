import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import { VitePluginNode } from 'vite-plugin-node'
import { copyDeployFiles, copyNativeModules } from './build-plugins/index.ts'

const dirname = import.meta.dirname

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
    outDir: './dist-ssr',
    emptyOutDir: true,
    minify: false,
    rolldownOptions: {
      output: {
        entryFileNames: 'index.mjs',
        codeSplitting: false,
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
      // 邮件模板按目录整体复制到 dist-ssr/mail
      'resource/mail',
      // 密钥按目录整体复制到 dist-ssr/secrets
      'resource/secrets',
    ]),
    copyNativeModules(),
  ],
})
