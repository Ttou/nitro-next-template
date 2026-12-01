import { Enum } from 'enum-plus'

/**
 * 缓存键前缀枚举，用于聚合参数、字典等低频变更数据的缓存命名
 */
export const CacheKeyEnum = Enum({
  /** 系统参数缓存前缀，完整键为 `sys_config:{configKey}` */
  SYS_CONFIG_KEY: 'sys_config:',
  /** 字典数据缓存前缀，完整键为 `sys_dict:{dictType}` */
  SYS_DICT_KEY: 'sys_dict:',
})

/** 参数按键查询的缓存键，写操作后需按同一键失效 */
export function systemConfigCacheKey(configKey: string) {
  return `${CacheKeyEnum.SYS_CONFIG_KEY}${configKey}`
}

/** 字典按键查询的缓存键（内容为字典数据列表），数据变更后按字典类型失效 */
export function systemDictCacheKey(dictType: string) {
  return `${CacheKeyEnum.SYS_DICT_KEY}${dictType}`
}
