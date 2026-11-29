import { Enum } from 'enum-plus'

export const CacheKeyEnum = Enum({
  SYS_CONFIG_KEY: 'sys_config:',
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
