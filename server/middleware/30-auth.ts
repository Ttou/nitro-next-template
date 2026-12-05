import type { H3Event } from 'nitro/h3'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'

/** 无需登录即可访问的接口；其余 /api 路由默认要求登录 */
const PUBLIC_PATHS = new Set([
  '/api/auth/forgot-password',
  '/api/auth/login',
  '/api/auth/login-options',
  '/api/auth/public-key',
  '/api/auth/register',
  '/api/auth/register-options',
  '/api/auth/resend-verification',
  '/api/auth/reset-password',
  '/api/auth/verify-email',
  '/api/captcha/image',
])

/** 前缀放行的接口（遥测上报由采集端自行鉴权） */
const PUBLIC_PREFIXES = [
  '/api/telemetry/',
]

const loginRequired = AuthGuard.requireLogin()

/**
 * 全局中间件：/api 路由默认需要登录，公开接口在下方白名单中显式放行。
 * 非 /api 路径（如开发态接口文档）不走登录校验。
 */
export default function authMiddleware(event: H3Event, next: () => unknown) {
  const pathname = event.url.pathname.replace(/\/+$/, '') || '/'

  const isPublic = !pathname.startsWith('/api/')
    || PUBLIC_PATHS.has(pathname)
    || PUBLIC_PREFIXES.some(prefix => pathname.startsWith(prefix))

  return isPublic
    ? next()
    : loginRequired(event, next)
}
