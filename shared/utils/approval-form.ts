/**
 * 审批表单规则的通用处理：展开规则树、判断必填、把表单值格式化成可读文本。
 *
 * 服务端校验与前端详情展示共用，避免两处各自实现一遍 form-create 规则解析。
 */
import type { IApprovalFormRule, IApprovalFormValue } from '../types/approval.ts'

/** 递归展开规则树，只返回带 `field` 的录入组件（布局容器本身不参与提交） */
export function flattenApprovalRules(rules: IApprovalFormRule[]): IApprovalFormRule[] {
  const result: IApprovalFormRule[] = []

  for (const rule of rules) {
    if (rule.field) {
      result.push(rule)
    }

    if (Array.isArray(rule.children) && rule.children.length > 0) {
      result.push(...flattenApprovalRules(rule.children))
    }
  }

  return result
}

/** 规则是否必填：form-create 把必填放在 `validate` 的任意一项里 */
export function isApprovalRuleRequired(rule: IApprovalFormRule): boolean {
  return (rule.validate ?? []).some(item => item.required === true)
}

/** 表单值是否为空：空串、空数组、null / undefined 都算未填 */
export function isApprovalValueEmpty(value: unknown): boolean {
  return value === undefined
    || value === null
    || value === ''
    || (Array.isArray(value) && value.length === 0)
}

/** 根据规则的 options 把取值映射成文案 */
function readOptionLabel(rule: IApprovalFormRule, value: unknown): string | undefined {
  const option = (rule.options ?? []).find(item => String(item.value) === String(value))

  return option?.label
}

/** 附件记录的文件名，兼容历史上直接存地址的字符串值 */
function readAttachmentName(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value || undefined
  }

  if (value && typeof value === 'object' && 'name' in value) {
    const name = (value as { name?: unknown }).name

    return typeof name === 'string' && name
      ? name
      : undefined
  }

  return undefined
}

/**
 * 表单值格式化为详情页展示用的文本。
 *
 * 附件列出文件名，下拉 / 单选 / 多选映射选项文案，开关显示是 / 否，其余转字符串。
 */
export function formatApprovalRuleValue(rule: IApprovalFormRule, value?: unknown): string {
  if (isApprovalValueEmpty(value)) {
    return '-'
  }

  const type = rule.type ?? 'input'

  if (type === 'upload') {
    const files = Array.isArray(value)
      ? value
      : [value]
    const names = files
      .map(readAttachmentName)
      .filter((name): name is string => Boolean(name))

    return names.length > 0
      ? names.join('、')
      : `${files.length} 个附件`
  }

  if (type === 'switch') {
    return value ? '是' : '否'
  }

  if (Array.isArray(value)) {
    return value
      .map(item => readOptionLabel(rule, item) ?? String(item))
      .join('、')
  }

  return readOptionLabel(rule, value) ?? String(value)
}

/**
 * 取表单规则里的默认值：周期发起没有申请人填写，使用设计器配置的初始值。
 */
export function getApprovalDefaultFormData(rules: IApprovalFormRule[]): IApprovalFormValue {
  const values: IApprovalFormValue = {}

  for (const rule of flattenApprovalRules(rules)) {
    if (rule.field && rule.value !== undefined && rule.value !== null) {
      values[rule.field] = rule.value as IApprovalFormValue[string]
    }
  }

  return values
}

/** 把整份表单值按规则顺序整理为展示条目 */
export function formatApprovalFormValues(
  rules: IApprovalFormRule[],
  values: IApprovalFormValue,
): Array<{ title: string, text: string }> {
  return flattenApprovalRules(rules).map(rule => ({
    title: rule.title ?? rule.field ?? '-',
    text: formatApprovalRuleValue(rule, values[rule.field!]),
  }))
}
