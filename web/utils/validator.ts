import type { FormItemRule, FormRules } from 'element-plus'
import { plainToInstance } from 'class-transformer'
import { validateSync } from 'class-validator'

export interface ValidatorFormRulesOptions {
  /**
   * 返回完整表单值
   *
   * 传入后会额外执行对象级校验（如「两次密码不一致」的跨字段校验），
   * 并把落到当前字段的错误挂回对应的 form-item
   */
  model?: () => object
  /** DTO 之外仍需校验的表单字段，按字段追加到生成的规则后 */
  extra?: FormRules
}

/** 表单清空后的空值：输入框是 ''、下拉框/日期是 null、未赋值是 undefined */
function isBlank(value: unknown) {
  return value === '' || value === null || value === undefined
}

/**
 * 用 class-validator DTO 生成 element-plus 表单规则
 *
 * 与后端共用同一份 DTO 类，校验失败时取该字段的第一条 class-validator 提示；
 * 未渲染 form-item 的字段不会参与校验（如隐藏的 captchaId）。
 * 空值按 undefined 校验：可选字段清空不会误报，必填字段仍给出 DTO 里的「不能为空」提示。
 *
 * @param DtoClass 请求 DTO 类
 * @param options 完整表单值与额外规则
 */
export function validatorFormRules<T extends object>(
  DtoClass: new () => T,
  options: ValidatorFormRulesOptions = {},
): FormRules {
  const rules: Record<string, FormItemRule[]> = {}
  // ApiProperty 会把字段名记录到 swagger 元数据里（形如 `:field`），实例枚举不到时用它兜底
  const metaKeys = (Reflect.getMetadata?.('swagger/apiModelPropertiesArray', DtoClass.prototype) as string[] | undefined)
    ?.map(key => key.replace(/^:/, ''))
  const keys = new Set([
    ...Object.keys(new DtoClass()),
    ...(metaKeys ?? []),
  ])

  for (const key of keys) {
    rules[key] = [
      {
        trigger: ['blur', 'change'],
        validator: (_rule, value, callback) => {
          const model = options.model?.() ?? {}
          const input = {
            ...model,
            [key]: isBlank(value)
              ? undefined
              : value,
          }
          const instance = plainToInstance(DtoClass, input)
          const error = validateSync(instance, {
            validationError: { target: false, value: false },
          }).find(item => item.property === key)

          if (error) {
            callback(new Error(Object.values(error.constraints ?? {})[0] ?? '格式不正确'))
            return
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

  return rules as FormRules
}
