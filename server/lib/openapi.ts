import type { NitroRouteMeta } from 'nitro/types'
import type { z } from 'zod'
import { createSchema } from 'zod-openapi'

/** 路由级 OpenAPI operation 定义 */
type IOpenAPIOperation = NonNullable<NitroRouteMeta['openAPI']>

/** 路由文件目录前缀，用于从 `import.meta.url` 反推分组与操作名 */
const ROUTE_FILE_PREFIX = '/server/routes/api/'

/** kebab / snake 片段转 PascalCase */
function toPascalCase(segment: string) {
  return segment
    .split(/[-_]+/)
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join('')
}

/**
 * 从路由文件 URL 推导 OpenAPI 的 tag 与 action
 *
 * 例：`server/routes/api/system/dict/data/export.post.ts`
 * → `{ tag: 'SystemDictData', action: 'export' }`。
 *
 * 目录中的动态参数（如 `[uploadId]`）不参与 tag；文件名去掉 HTTP 方法后缀，
 * 动态文件名（如 `[template].get.ts`）取参数名作为 action。
 */
export function resolveOpenAPIName(source: string | URL) {
  const { pathname } = source instanceof URL
    ? source
    : new URL(source)
  const index = pathname.indexOf(ROUTE_FILE_PREFIX)
  const matched = index !== -1
  const relative = matched
    ? pathname.slice(index + ROUTE_FILE_PREFIX.length)
    : pathname
  const withoutMethod = relative.replace(/\.(?:get|post|put|patch|delete)\.ts$/, '')
  const segments = withoutMethod.split('/').filter(Boolean)
  const fileBase = (segments.pop() ?? 'handler').replace(/^\[(.*)\]$/, '$1')
  const dirs = segments.filter(segment => !segment.startsWith('['))
  const action = toPascalCase(fileBase)

  return {
    tag: matched
      ? dirs.map(toPascalCase).join('') || 'Api'
      : 'Api',
    action: action.charAt(0).toLowerCase() + action.slice(1),
  }
}

/**
 * 构造路由 OpenAPI 元数据
 *
 * tag 与 action 直接由所在文件路径推导，operationId 固定为 `{tag}_{action}`、
 * tags 固定为 `[tag]`，路由文件只需关心 summary、responses 等业务字段。
 *
 * @param source 当前路由文件 URL，传 `import.meta.url`
 * @param operation 其余 operation 字段（summary、responses、requestBody 等）
 */
export function openAPIMeta(
  source: string | URL,
  operation: Omit<IOpenAPIOperation, 'operationId' | 'tags'> = {},
): IOpenAPIOperation {
  const { tag, action } = resolveOpenAPIName(source)

  return {
    operationId: `${tag}_${action}`,
    tags: [tag],
    ...operation,
  }
}

/**
 * 递归去掉 `additionalProperties`
 *
 * zod 的 output 方向会渲染出 `additionalProperties: false`（解析时剥离未知字段），
 * 但接口响应并非封闭结构，保留会与实际返回不符。
 */
function stripAdditionalProperties<T>(value: T): T {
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
 * 这里改用 zod-openapi 转换（与迁移前文档保持一致），并把组件放进 `$defs`，
 * 由文档模块统一提升到 `components/schemas`。
 */
function openAPIResponseSchema(schema: unknown) {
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
 * 使别名 DTO 继续输出为 allOf 引用（与迁移前文档一致，避免类型被内联）
 */
export function openAPIValidatedSchema<S extends z.ZodType>(schema: S): S {
  return openAPIResponseSchema(schema) as unknown as S
}

/** 是否为带 `~standard` 的 Zod / Standard Schema */
function isStandardSchema(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && '~standard' in value
}

/**
 * 构造成功响应定义
 *
 * 统一三种形态，省掉每个路由手写 `responses: { 200: { description, schema } }`：
 * - 传 Zod DTO → 交给 `openAPIResponseSchema` 转换（支持 `Date` 与 `override`）
 * - 传普通对象 → 视为 JSON Schema 直接写入 `content`（Zod 表达不了的场景，如文件流）
 * - 不传 → 仅声明 200 无返回体
 */
export function openAPIResponses(
  body?: unknown,
  options: {
    /** 响应内容类型，默认 `application/json` */
    contentType?: string
    /** 响应描述，默认「请求成功」 */
    description?: string
  } = {},
) {
  const { contentType = 'application/json', description = '请求成功' } = options

  if (!body) {
    return {
      200: { description },
    }
  }

  // 文档模块仅在开发态加载，生产环境不构造 schema 转换包装
  if (!import.meta.dev) {
    return {
      200: { description },
    }
  }

  return {
    200: isStandardSchema(body)
      ? {
          description,
          schema: openAPIResponseSchema(body),
        }
      : {
          description,
          content: {
            [contentType]: { schema: body },
          },
        },
  }
}
