import type { H3Event } from 'nitro/h3'
import { createExpressContext } from '@xlt-token/core'
import { setResponseHeader } from 'nitro/h3'

/**
 * 把 h3 事件包装成 xlt 的 HttpContext，与 Nest ContextService.createHttpContext 语义一致。
 * 没有用到 cookie，因此 get 一律返回 null。
 */
export function createXltHttpContext(event: H3Event) {
  return createExpressContext(
    {
      headers: Object.fromEntries(event.req.headers.entries()),
      query: Object.fromEntries(event.url.searchParams),
      _xltState: {},
    },
    {
      setHeader(name: string, value: string) {
        setResponseHeader(event, name, value)
      },
      cookie() {},
    },
  )
}
