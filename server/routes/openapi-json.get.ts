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
 * 只保留声明了 operationId 的接口
 *
 * nitro-openapi-schemas 会收录全部文件路由（含文档路由本身），
 * 这些路由没有接口契约，进入文档会让 alova 生成失败。
 */
function documentedPaths(paths: OpenAPIDocument['paths']) {
  const entries = Object.entries(paths ?? {})
    .map(([path, operations]) => [
      path,
      Object.fromEntries(
        Object.entries(operations).filter(([, operation]) => operation?.operationId),
      ),
    ] as [string, Record<string, OpenAPIOperation>])
    .filter(([, operations]) => Object.keys(operations).length > 0)
    // 路径按字典序输出，与迁移前的文档保持一致
    .sort(([a], [b]) => a.localeCompare(b))

  return Object.fromEntries(entries)
}

async function fetchDocument(path: string) {
  const response = await serverFetch(path)

  if (!response.ok) {
    throw new Error(`[openapi-json] ${path} 返回 ${response.status}`)
  }

  return await response.json() as OpenAPIDocument
}

/** dev 专用的接口文档：过滤无契约的文件路由后输出 */
export default defineHandler(async () => {
  if (APP_ENV !== AppEnvEnum.DEV) {
    throw new HTTPError({
      status: 404,
      message: 'Not Found',
    })
  }

  const document = await fetchDocument('/_openapi.json')

  return {
    ...document,
    paths: documentedPaths(document.paths),
  }
})
