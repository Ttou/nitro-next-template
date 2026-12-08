import type { ValidationArguments, ValidationOptions } from 'class-validator'
import { registerDecorator } from 'class-validator'

/** 枚举值校验器名称 */
export const IS_ENUM_VALUES = 'isEnumValues'

/**
 * 校验取值是否属于给定枚举值列表
 *
 * class-validator 的 `@IsEnum` 面向 TS 枚举对象，而项目里的枚举统一由 enum-plus 生成，
 * 这里按值列表校验，与前端下拉选项保持一致。
 */
export function IsEnumValues(values: readonly unknown[], validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: IS_ENUM_VALUES,
      target: object.constructor,
      propertyName,
      constraints: [values],
      options: validationOptions,
      validator: {
        validate(value: unknown) {
          return values.includes(value)
        },
      },
    })
  }
}

/** 相等校验器名称 */
export const IS_EQUAL = 'isEqual'

/**
 * 校验当前字段与另一个字段的取值一致（如确认密码）
 */
export function IsEqual(property: string, validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: IS_EQUAL,
      target: object.constructor,
      propertyName,
      constraints: [property],
      options: validationOptions,
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          const [relatedPropertyName] = args.constraints
          const relatedValue = (args.object as Record<string, unknown>)[relatedPropertyName as string]

          return value === relatedValue
        },
        defaultMessage(args: ValidationArguments) {
          const [relatedPropertyName] = args.constraints

          return `$property must equal to ${relatedPropertyName} exactly`
        },
      },
    })
  }
}

/** 密码强度校验器名称 */
export const IS_PASSWORD_STRENGTH = 'isPasswordStrength'

/** 密码包含的字符类别数：小写、大写、数字、特殊字符 */
function countPasswordCategories(value: string) {
  let count = 0

  if (/[a-z]/.test(value)) {
    count++
  }
  if (/[A-Z]/.test(value)) {
    count++
  }
  if (/\d/.test(value)) {
    count++
  }
  if (/[^a-z0-9\s]/i.test(value)) {
    count++
  }

  return count
}

/**
 * 返回密码强度问题；通过校验时返回 undefined
 *
 * 同时供 DTO 装饰器与服务端解密后的密码校验复用，保证提示文案一致。
 */
export function getPasswordStrengthMessage(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length === 0) {
    return '密码不能为空'
  }

  if (value.length < 8) {
    return '密码长度不能少于8位'
  }

  if (value.length > 32) {
    return '密码长度不能超过32位'
  }

  if (/\s/.test(value)) {
    return '密码不能包含空白字符'
  }

  if (countPasswordCategories(value) < 3) {
    return '密码需包含大写字母、小写字母、数字、特殊字符中的至少三类'
  }

  return undefined
}

/**
 * 密码强度：至少包含大写字母、小写字母、数字、特殊字符中的三类
 *
 * 长度与空白字符约束由 `@MinLength` / `@MaxLength` / `@Matches` 组合表达，
 * 这里只负责字符类别数，便于给出独立的错误提示。
 */
export function IsPasswordStrength(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: IS_PASSWORD_STRENGTH,
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown) {
          return countPasswordCategories(typeof value === 'string'
            ? value
            : '') >= 3
        },
      },
    })
  }
}
