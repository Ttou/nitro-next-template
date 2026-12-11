/**
 * 节点条件求值：按表单值判断某个审批节点是否参与本次流程。
 *
 * 条件只在提交时求值一次（表单值提交后不再变化），不满足的节点直接从快照里剔除；
 * 前后端共用同一实现，前端用于配置提示，服务端是最终判定。
 */
import type { IApprovalFormValue, IApprovalNodeCondition } from '../types/approval.ts'
import { isApprovalValueEmpty } from './approval-form.ts'

/** 条件值统一成字符串数组，便于 in / notIn 比较 */
function toValueList(value: string | string[] | undefined): string[] {
  if (value === undefined || value === null || value === '') {
    return []
  }

  return (Array.isArray(value)
    ? value
    : [value])
    .filter(item => item !== undefined && item !== null && item !== '')
    .map(item => String(item))
}

/** 实际值是否命中条件值；多选值任意一项命中即可 */
function matchValue(actual: unknown, expected: string[]): boolean {
  const actualList = Array.isArray(actual)
    ? actual
    : [actual]

  return actualList.some(item => expected.includes(String(item)))
}

/**
 * 求值单个节点条件：无条件直接通过。
 *
 * - eq / ne：字符串化比较，多选值任意一项命中即算相等；
 * - gt / gte / lt / lte：按数字比较，任一侧不是数字即不满足；
 * - in / notIn：命中条件值集合；
 * - empty / notEmpty：空串、空数组、null 均算空。
 */
export function evaluateApprovalNodeCondition(
  condition: IApprovalNodeCondition | null | undefined,
  formData: IApprovalFormValue,
): boolean {
  if (!condition) {
    return true
  }

  const actual = formData[condition.field]
  const expected = toValueList(condition.value)

  switch (condition.operator) {
    case 'empty':
      return isApprovalValueEmpty(actual)
    case 'notEmpty':
      return !isApprovalValueEmpty(actual)
    case 'in':
      return matchValue(actual, expected)
    case 'notIn':
      return !matchValue(actual, expected)
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const left = Number(actual)
      const right = Number(expected[0])

      if (!Number.isFinite(left) || !Number.isFinite(right)) {
        return false
      }

      if (condition.operator === 'gt') {
        return left > right
      }

      if (condition.operator === 'gte') {
        return left >= right
      }

      return condition.operator === 'lt'
        ? left < right
        : left <= right
    }
    default: {
      const equal = matchValue(actual, expected)

      return condition.operator === 'ne'
        ? !equal
        : equal
    }
  }
}
