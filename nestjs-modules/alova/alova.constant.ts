import type { AlovaGenerics, AlovaOptions } from 'alova'
import adapterFetch from 'alova/fetch'

/**
 * alova 模块的注入 token、默认请求配置与响应解析逻辑。
 */

/** 注入 alova 实例的 DI token */
export const ALOVA_INSTANCE = Symbol('ALOVA_INSTANCE')

/** 解析响应体：空响应返回 null，非 JSON 内容原样返回文本 */
async function parseBody(response: Response) {
  const text = await response.text()

  if (!text) {
    return null
  }

  try {
    return JSON.parse(text)
  }
  catch {
    return text
  }
}

/**
 * 统一响应处理：非 2xx 时优先取响应体中的 message 作为错误信息，
 * 取不到再回落到 statusText 或状态码
 */
async function onSuccess(response: Response) {
  const data = await parseBody(response)

  if (!response.ok) {
    let message = response.statusText

    if (data && typeof data === 'object' && 'message' in data && typeof data.message === 'string') {
      message = data.message
    }
    else if (typeof data === 'string' && data) {
      message = data
    }

    throw new Error(message || `请求失败: ${response.status}`)
  }

  return data
}

/** 合并进 createAlova 的默认配置，requestAdapter 必填故这里用完整类型 */
export const defaultOptions: AlovaOptions<AlovaGenerics> = {
  requestAdapter: adapterFetch(),
  cacheFor: null,
  responded: { onSuccess },
}
