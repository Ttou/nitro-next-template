import type { IApprovalFormRule, IApprovalFormValue } from '~shared/types'
import { BadRequestException } from '@nestjs/common'
import { flattenApprovalRules, isApprovalRuleRequired, isApprovalValueEmpty } from '~shared/utils'

/** 数值类控件：form-create 的 inputNumber / number 都按数字校验 */
const NUMBER_RULE_TYPES = new Set(['inputNumber', 'number'])
/** 多值控件：校验数组且元素必须在 options 内 */
const ARRAY_RULE_TYPES = new Set(['checkbox', 'multiSelect'])
/** 单值选择控件：取值必须在 options 内 */
const SINGLE_SELECT_RULE_TYPES = new Set(['select', 'radio'])

/** 读取规则 props 里的数值配置（如 maxlength / limit / min / max） */
function readNumberProp(rule: IApprovalFormRule, key: string): number | undefined {
  const value = rule.props?.[key]

  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined
}

/**
 * 表单值与模板规则的二次校验。
 *
 * 前端由 form-create 做一次校验，这里按规则的 `field` / `title` / `type` / `validate` / `props`
 * 兜底，防止绕过前端提交非法数据；未识别的控件类型只校验必填，保持向后兼容。
 */
export function validateApprovalFormData(rules: IApprovalFormRule[], formData: IApprovalFormValue): void {
  const errors: string[] = []

  for (const rule of flattenApprovalRules(rules)) {
    const label = rule.title ?? rule.field ?? '字段'
    const value = formData[rule.field!]

    if (isApprovalValueEmpty(value)) {
      if (isApprovalRuleRequired(rule)) {
        errors.push(`${label}不能为空`)
      }

      continue
    }

    const type = rule.type ?? 'input'
    const options = rule.options ?? []

    if (NUMBER_RULE_TYPES.has(type)) {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        errors.push(`${label}必须是数字`)
        continue
      }

      const min = readNumberProp(rule, 'min')
      const max = readNumberProp(rule, 'max')

      if (min !== undefined && value < min) {
        errors.push(`${label}不能小于 ${min}`)
      }
      else if (max !== undefined && value > max) {
        errors.push(`${label}不能大于 ${max}`)
      }
    }
    else if (type === 'upload') {
      // 附件值是文件记录数组；`limit` 为 1 时 form-create 会退回单个记录，这里统一成数组再校验
      const files: unknown[] = Array.isArray(value)
        ? value
        : [value]
      const valid = files.every(item => Boolean(item)
        && typeof item === 'object'
        && typeof (item as { id?: unknown }).id === 'string')

      if (!valid) {
        errors.push(`${label}格式不正确`)
        continue
      }

      const limit = readNumberProp(rule, 'limit')

      if (limit !== undefined && files.length > limit) {
        errors.push(`${label}最多上传 ${limit} 个`)
      }
    }
    else if (ARRAY_RULE_TYPES.has(type)) {
      if (!Array.isArray(value)) {
        errors.push(`${label}格式不正确`)
        continue
      }

      if (options.length > 0 && value.some(item => !options.some(option => String(option.value) === String(item)))) {
        errors.push(`${label}取值不正确`)
      }
    }
    else if (SINGLE_SELECT_RULE_TYPES.has(type)) {
      if (options.length > 0 && !options.some(option => String(option.value) === String(value))) {
        errors.push(`${label}取值不正确`)
      }
    }
    else if (type === 'switch') {
      if (typeof value !== 'boolean') {
        errors.push(`${label}格式不正确`)
      }
    }
    else if (type === 'input' || type === 'textarea' || type === 'password') {
      if (typeof value !== 'string') {
        errors.push(`${label}格式不正确`)
        continue
      }

      const maxlength = readNumberProp(rule, 'maxlength')

      if (maxlength !== undefined && value.length > maxlength) {
        errors.push(`${label}不能超过 ${maxlength} 字`)
      }
    }
  }

  if (errors.length > 0) {
    throw new BadRequestException(errors.join('；'))
  }
}
