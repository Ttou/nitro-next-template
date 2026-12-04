import type { z } from 'zod'
import { createSchema } from 'zod-openapi'

/**
 * 递归去掉 `additionalProperties`
 *
 * zod 的 output 方向会渲染出 `additionalProperties: false`（解析时剥离未知字段），
 * 但接口响应并非封闭结构，保留会与实际返回不符。
 */
export function stripAdditionalProperties<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(item => stripAdditionalProperties(item)) as T
  }

  if (!value || typeof value !== 'object') {
    return value
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== 'additionalProperties')
      .map(([key, item]) => [
        key,
        stripAdditionalProperties(item),
      ]),
  ) as T
}

/**
 * 把 zod schema 包装成 nitro-openapi-schemas 可消费的 Standard Schema
 *
 * 该模块直接调用 `~standard.jsonSchema`，zod 原生转换不支持 `Date`，会直接抛错；
 * 这里改用 zod-openapi 转换（与 Nest 旧文档保持一致），并把组件放进 `$defs`，
 * 由文档模块统一提升到 `components/schemas`。
 */
export function openAPIResponseSchema(schema: unknown) {
  const convert = (io: 'input' | 'output') => {
    const { schema: root, components } = createSchema(schema as never, {
      io,
      openapiVersion: '3.0.0',
    })
    const defs = io === 'output'
      ? stripAdditionalProperties(components ?? {})
      : components ?? {}
    const json = (io === 'output'
      ? stripAdditionalProperties(root)
      : root) as Record<string, unknown>

    if (typeof json.$ref === 'string') {
      return {
        $ref: json.$ref.replace('#/components/schemas/', '#/$defs/'),
        $defs: defs,
      }
    }

    return {
      ...json,
      ...(Object.keys(defs).length > 0
        ? { $defs: defs }
        : {}),
    }
  }

  const standard = (schema as { '~standard'?: Record<string, unknown> })['~standard']

  return {
    '~standard': {
      version: 1,
      vendor: standard?.vendor ?? 'zod',
      validate: standard?.validate,
      jsonSchema: {
        input: () => convert('input'),
        output: () => convert('output'),
      },
    },
  }
}

/**
 * 校验用的别名 schema：运行时委托 zod 校验，文档转换走 zod-openapi，
 * 使别名 DTO 继续输出为 allOf 引用（与旧 Nest 文档一致，避免类型被内联）
 */
export function openAPIValidatedSchema<S extends z.ZodType>(schema: S): S {
  return openAPIResponseSchema(schema) as unknown as S
}
