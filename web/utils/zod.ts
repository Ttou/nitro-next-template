import type { FormItemRule, FormRules } from 'element-plus'
import type { z } from 'zod'

export interface IZodFormRulesOptions {
  /**
   * 返回完整表单值
   *
   * 传入后会额外执行 schema 上的对象级校验（如「两次密码不一致」的 refine），
   * 并把落到当前字段的错误挂回对应的 form-item
   */
  model?: () => object
  /** DTO 之外仍需校验的表单字段，按字段追加到生成的规则后 */
  extra?: FormRules
}

/** 表单清空后的空值：输入框是 ''、下拉框/日期是 null、未赋值是 undefined */
function isEmptyValue(value: unknown): boolean {
  return value === '' || value === null || value === undefined
}

/** 与逐字段校验保持一致，空值统一按 undefined 交给 schema */
function normalizeModel(model: object): Record<string, unknown> {
  const normalized: Record<string, unknown> = {}

  for (const [key, value] of Object.entries(model)) {
    if (isEmptyValue(value)) {
      normalized[key] = undefined
    }
    else {
      normalized[key] = value
    }
  }

  return normalized
}

/**
 * 用 zod schema 生成 element-plus 表单规则
 *
 * 每个字段只取 schema 中对应字段单独校验，保留 blur/change 触发与行内错误提示；
 * 未渲染 form-item 的字段不会参与校验（如隐藏的 captchaId）。
 * 空值按 undefined 校验：可选字段清空不会误报，必填字段仍给出 DTO 里的「不能为空」提示。
 *
 * @param schema 字段与表单 model 同构的 zod object schema
 * @param options 完整表单值与额外规则
 */
export function zodFormRules<S extends z.ZodObject>(
  schema: S,
  options: IZodFormRulesOptions = {},
): FormRules<z.infer<S>> {
  const rules: Record<string, FormItemRule[]> = {}

  for (const [key, field] of Object.entries(schema.shape)) {
    rules[key] = [
      {
        trigger: ['blur', 'change'],
        validator: (_rule, value, callback) => {
          let input: unknown = value

          if (isEmptyValue(value)) {
            input = undefined
          }

          const result = (field as z.ZodType).safeParse(input)

          if (!result.success) {
            callback(new Error(result.error.issues[0]?.message ?? '格式不正确'))
            return
          }

          if (options.model) {
            const whole = schema.safeParse(normalizeModel(options.model()))
            const issue = whole.success
              ? undefined
              : whole.error.issues.find(item => item.path[0] === key)

            if (issue) {
              callback(new Error(issue.message))
              return
            }
          }

          callback()
        },
      },
    ]
  }

  for (const [key, extra] of Object.entries(options.extra ?? {})) {
    const current = rules[key] ?? []

    if (extra) {
      if (Array.isArray(extra)) {
        current.push(...extra)
      }
      else {
        current.push(extra)
      }
    }

    rules[key] = current
  }

  return rules as FormRules<z.infer<S>>
}
