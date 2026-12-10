/** 应用配置（IConfig）注入令牌 */
export const CONFIG = Symbol('CONFIG')

/** 配置热更新事件：在可热更配置写入后推送最新 IConfig */
export const CONFIG_CHANGES = Symbol('CONFIG_CHANGES')
