import type { IUserAgentSerDto } from '~shared/dtos'
import { flattenObject, toCamelCaseKeys } from 'es-toolkit'
import { UAParser } from 'ua-parser-js'

/**
 * 解析用户代理
 *
 * 放在 server 侧：`ua-parser-js` 与 `es-toolkit` 只在服务端使用，若留在
 * `shared/dtos` 里，经 barrel 会让 28 个 import `~shared/dtos` 的前端文件都能到达它。
 * 当前构建已能摇掉，但这是打包器行为而非结构保证。
 */
export function parseUserAgent(userAgent: string): IUserAgentSerDto {
  // ua 是原始字符串，不需要展开
  const { ua, ...remainingFields } = UAParser(userAgent)
  return toCamelCaseKeys(flattenObject(remainingFields as Record<string, unknown>)) as IUserAgentSerDto
}
