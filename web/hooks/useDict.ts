import type { ISysDictDataEntityDto } from '~web/apis/globals'
import { ref } from 'vue'

/**
 * 批量加载字典数据
 *
 * 传入字典类型（如 `sys.user.sex`）后并发请求，结果以 `dictType` 为 key 存入 Map。
 * 返回的是响应式 ref，但数据是异步填充的：调用方需容忍首次渲染时的空 Map。
 * 请求失败不会抛错（由请求拦截器统一提示），对应 key 保持缺失。
 */
export function useDict(dictTypes: string[] = []) {
  const dict = ref<Map<string, ISysDictDataEntityDto[]>>(new Map())

  Promise.all(dictTypes.map(dictType => Apis.SystemDictType.findByKey({
    params: { dictType },
  }))).then((values) => {
    for (const value of values) {
      dict.value.set(value[0].dictType, value)
    }
  })

  return dict
}
