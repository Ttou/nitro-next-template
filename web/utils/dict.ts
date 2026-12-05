import type { ISysDictDataEntityDto } from '~web/apis/globals'

/**
 * 字典转选项
 * @param dict
 */
export function dictToOptions(dict?: ISysDictDataEntityDto[]) {
  if (!dict) {
    return []
  }
  return dict.map(item => ({
    label: item.dictLabel,
    value: item.dictValue,
  }))
}
