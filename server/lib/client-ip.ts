import type { H3Event } from 'nitro/h3'
import { isIP } from 'node:net'
import { getRequestIP } from 'nitro/h3'

/**
 * 从代理头取真实客户端地址
 *
 * 服务部署在 nginx 之后，socket 对端是代理容器而不是用户：
 * - `X-Real-IP` 由 nginx 用 `$remote_addr` 覆盖写入，不可被客户端伪造，优先采信；
 * - `X-Forwarded-For` 由代理在末尾追加，最左跳来自客户端、可伪造，因此取最右一跳。
 * 取值必须能解析成合法 IP，否则回落到 socket 地址。
 */
function readForwardedIp(event: H3Event): string | undefined {
  const realIp = event.req.headers.get('x-real-ip')?.trim()

  if (realIp && isIP(realIp)) {
    return realIp
  }

  const forwarded = event.req.headers.get('x-forwarded-for')

  if (!forwarded) {
    return undefined
  }

  const lastHop = forwarded
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
    .at(-1)

  return lastHop && isIP(lastHop)
    ? lastHop
    : undefined
}

/** 取客户端 IP：优先代理头，直连时回落到 socket 远端地址 */
export function getClientIp(event: H3Event) {
  return readForwardedIp(event) ?? getRequestIP(event) ?? 'unknown'
}
