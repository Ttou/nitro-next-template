import type { H3Event } from 'nitro/h3'
import { BlockList, isIP } from 'node:net'
import { env } from 'node:process'
import { getRequestIP } from 'nitro/h3'

/**
 * 默认可信代理网段：回环与私网。
 *
 * 直连公网的请求 socket 对端是公网 IP，不在名单内，代理头一律不采信。
 * 可用 `TRUSTED_PROXY_CIDRS`（逗号分隔的 CIDR，`*` 表示无条件采信）覆盖，
 * 适用于拿不到 socket 地址的 serverless 运行时。
 */
const DEFAULT_TRUSTED_PROXY_CIDRS = [
  '127.0.0.0/8',
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
  '::1/128',
  'fc00::/7',
  'fe80::/10',
]

const configuredCidrs = env.TRUSTED_PROXY_CIDRS
  ?.split(',')
  .map(cidr => cidr.trim())
  .filter(Boolean)

const trustedProxies = new BlockList()
const trustAllProxies = (configuredCidrs ?? DEFAULT_TRUSTED_PROXY_CIDRS).includes('*')

function addCidr(cidr: string): void {
  const [address, prefix] = cidr.split('/')
  const version = isIP(address)

  if (!version) {
    throw new TypeError(`TRUSTED_PROXY_CIDRS 含非法地址：${cidr}`)
  }

  trustedProxies.addSubnet(
    address,
    prefix
      ? Number(prefix)
      : (version === 6
          ? 128
          : 32),
    version === 6
      ? 'ipv6'
      : 'ipv4',
  )
}

for (const cidr of configuredCidrs ?? DEFAULT_TRUSTED_PROXY_CIDRS) {
  if (cidr !== '*') {
    addCidr(cidr)
  }
}

/** `::ffff:127.0.0.1` 这类 IPv4-mapped 地址要先还原成 IPv4 才能命中网段 */
function normalizeIp(ip: string): { address: string, family: 'ipv4' | 'ipv6' } | undefined {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)

  if (mapped) {
    return { address: mapped[1], family: 'ipv4' }
  }

  const version = isIP(ip)

  return version
    ? {
        address: ip,
        family: version === 6
          ? 'ipv6'
          : 'ipv4',
      }
    : undefined
}

function isTrustedProxy(ip: string | undefined): boolean {
  if (trustAllProxies) {
    return true
  }

  if (!ip) {
    return false
  }

  const normalized = normalizeIp(ip)

  return normalized
    ? trustedProxies.check(normalized.address, normalized.family)
    : false
}

/**
 * 从代理头取真实客户端地址
 *
 * 只有 socket 对端是可信代理时才采信代理头，否则直连客户端可以伪造 `X-Real-IP`，
 * 绕过登录 IP 封锁并向审计日志写入假 IP。
 *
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

/** 取客户端 IP：socket 对端是可信代理时优先代理头，否则直接用 socket 远端地址 */
export function getClientIp(event: H3Event) {
  const socketIp = getRequestIP(event) ?? 'unknown'

  return isTrustedProxy(socketIp)
    ? readForwardedIp(event) ?? socketIp
    : socketIp
}
