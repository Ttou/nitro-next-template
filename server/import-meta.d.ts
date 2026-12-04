/** Nitro 开发与构建期都会把 import.meta.glob 展开为静态模块表 */
interface ImportMeta {
  glob: <T = Record<string, unknown>>(
    patterns: string | string[],
    options: { eager: true },
  ) => Record<string, T>
}
