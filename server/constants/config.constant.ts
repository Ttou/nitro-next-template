/**
 * 系统参数的敏感键
 *
 * 敏感值不在列表、导出与按 key 查询的响应里明文返回，只给掩码；
 * 编辑表单会带着掩码提交，更新接口遇到掩码时保留库中现值，避免把掩码写进配置。
 */
export const SENSITIVE_CONFIG_KEYS = new Set([
  'sys.user.initPassword',
])

/** 敏感配置值的占位符 */
export const CONFIG_VALUE_MASK = '******'

/** 敏感键的值替换为掩码，其余原样返回 */
export function maskConfigValue<T extends { configKey: string, configValue: string }>(row: T): T {
  return SENSITIVE_CONFIG_KEYS.has(row.configKey)
    ? { ...row, configValue: CONFIG_VALUE_MASK }
    : row
}
