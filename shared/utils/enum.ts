interface IEnumLabelSource<T extends string> {
  values: readonly T[]
  label: (value: T) => string
}

/**
 * 根据枚举值或标签反查枚举值
 *
 * 导入表格里通常填写标签（如「是」「全部数据」），同时兼容直接填写枚举值
 */
export function enumValueByLabel<T extends string>(enumObj: IEnumLabelSource<T>, input?: unknown): T | undefined {
  if (typeof input !== 'string') {
    return undefined
  }

  const value = input.trim()

  if (!value) {
    return undefined
  }

  return enumObj.values.find(item => item === value || enumObj.label(item) === value)
}
