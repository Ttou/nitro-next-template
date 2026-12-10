/**
 * 全局类型声明：通用可空类型、Vue 单文件组件模块声明。
 */
declare type INullable<T> = T | null

declare module '*.vue' {
  import type { DefineComponent } from 'vue'

  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
  export default component
}

/**
 * class-transformer 的元数据仓库只从内部路径导出，
 * 性能补丁按 cjs / esm5 两种分发分别引入。
 */
declare module 'class-transformer/cjs/storage.js' {
  /** 全局元数据仓库（cjs 分发） */
  export const defaultMetadataStorage: unknown
}

declare module 'class-transformer/esm5/storage' {
  /** 全局元数据仓库（esm5 分发） */
  export const defaultMetadataStorage: unknown
}
