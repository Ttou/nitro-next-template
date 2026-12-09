/**
 * Nacos 配置错误：统一加上 `[config]` 前缀，启动阶段失败时日志更直观。
 */
export class NacosConfigError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(`[config] ${message}`, options)
    this.name = 'NacosConfigError'
  }
}
