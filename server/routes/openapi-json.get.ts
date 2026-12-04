import { serverFetch } from 'nitro/app'
import { defineHandler, HTTPError } from 'nitro/h3'
import { APP_ENV, AppEnvEnum } from '~server/enums'

interface OpenAPIOperation {
  operationId?: string
  [key: string]: unknown
}

interface OpenAPIDocument {
  openapi?: string
  info?: Record<string, unknown>
  paths?: Record<string, Record<string, OpenAPIOperation>>
  components?: { schemas?: Record<string, unknown> } & Record<string, unknown>
  [key: string]: unknown
}

/**
 * 只保留声明了 operationId 的 h3 接口
 *
 * nitro-openapi-schemas 会收录全部文件路由（含兜底与文档路由本身），
 * 这些路由没有接口契约，进入文档会让 alova 生成失败。
 */
function documentedPaths(paths: OpenAPIDocument['paths']) {
  return Object.fromEntries(
    Object.entries(paths ?? {})
      .map(([path, operations]) => [
        path,
        Object.fromEntries(
          Object.entries(operations).filter(([, operation]) => operation?.operationId),
        ),
      ])
      .filter(([, operations]) => Object.keys(operations).length > 0),
  )
}

/** 合并 Nest 旧文档与 h3 文档：h3 已迁移接口优先，其余沿用旧文档；路径按字典序输出，迁移时不产生顺序漂移 */
function mergeDocuments(own: OpenAPIDocument, legacy: OpenAPIDocument): OpenAPIDocument {
  const ownPaths = documentedPaths(own.paths)
  const legacyPaths = Object.fromEntries(
    Object.entries(legacy.paths ?? {}).filter(([path]) => !(path in ownPaths)),
  )
  const paths = Object.fromEntries(
    Object.entries({
      ...legacyPaths,
      ...ownPaths,
    }).sort(([a], [b]) => a.localeCompare(b)),
  ) as Record<string, Record<string, OpenAPIOperation>>

  return {
    ...legacy,
    ...own,
    paths,
    components: {
      ...legacy.components,
      ...own.components,
      schemas: {
        ...legacy.components?.schemas,
        ...own.components?.schemas,
      },
    },
  }
}

async function fetchDocument(path: string) {
  const response = await serverFetch(path)

  if (!response.ok) {
    throw new Error(`[openapi-json] ${path} 返回 ${response.status}`)
  }

  return await response.json() as OpenAPIDocument
}

/** dev 专用的双源合并文档：Nest 旧文档 + h3 新文档 */
export default defineHandler(async () => {
  if (APP_ENV !== AppEnvEnum.DEV) {
    throw new HTTPError({
      status: 404,
      message: 'Not Found',
    })
  }

  const [own, legacy] = await Promise.all([
    fetchDocument('/_openapi.json'),
    fetchDocument('/openapi-legacy-json'),
  ])

  return mergeDocuments(own, legacy)
})
