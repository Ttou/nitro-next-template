import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { env } from 'node:process'
import { NacosConfigClient } from 'nacos'
import { parse } from 'yaml'

/** 未配置 `NACOS_URL` 时的地址：本地 rnacos 默认端口 */
const DEFAULT_NACOS_URL = 'http://127.0.0.1:8848'

/** 默认分组 */
const DEFAULT_GROUP = 'DEFAULT_GROUP'

/** 单次请求超时：配置中心不可达时快速失败，不拖垮启动 */
const REQUEST_TIMEOUT_MS = 5_000

/** SDK 快照目录：放到系统临时目录，避免污染运行目录与用户 home */
const CACHE_DIR = join(tmpdir(), 'nitro-nacos-cache')

/** Nacos 配置读取参数 */
export interface INacosConfigOptions {
  /** 服务地址，如 `http://127.0.0.1:8848` */
  url: string
  /** 配置 ID，默认 `nitro-next-template-{env}.yaml` */
  dataId: string
  group: string
  /** 命名空间 ID，空串表示 public */
  namespace: string
  username?: string
  password?: string
}

/** 配置订阅句柄 */
export interface INacosConfigWatcher {
  close: () => void
}

/** Nacos 客户端与鉴权刷新信息 */
export interface INacosClientHandle {
  client: NacosConfigClient
  /** 开启鉴权时的 token 刷新间隔（毫秒），未开启为 undefined */
  refreshAfterMs?: number
}

/** 登录结果 */
interface INacosLoginResult {
  accessToken: string
  tokenTtl: number
}

/** 未设置或空串视为未配置 */
function readEnv(name: string): string | undefined {
  const value = env[name]
  return value === undefined || value === ''
    ? undefined
    : value
}

/** 补全协议并去掉结尾斜杠：`host:8848` → `http://host:8848` */
function normalizeUrl(raw: string) {
  const withProtocol = /^https?:\/\//.test(raw)
    ? raw
    : `http://${raw}`

  return withProtocol.replace(/\/+$/, '')
}

/**
 * 解析 Nacos 连接参数。
 *
 * 这些变量属于引导配置，必须先于应用配置存在，因此只能来自环境变量；
 * 应用配置本身（数据库、Redis、邮件、存储等）全部从 Nacos 读取。
 *
 * 开发环境默认使用本地 rnacos 的初始账号，生产必须通过 `NACOS_*` 显式注入。
 */
export function resolveNacosConfigOptions(appEnv: string): INacosConfigOptions {
  const devCredentials = appEnv === 'dev'
    ? { username: 'nacos', password: 'nacos' }
    : { username: undefined, password: undefined }

  return {
    url: normalizeUrl(readEnv('NACOS_URL') ?? DEFAULT_NACOS_URL),
    dataId: readEnv('NACOS_DATA_ID') ?? `nitro-next-template-${appEnv}.yaml`,
    group: readEnv('NACOS_GROUP') ?? DEFAULT_GROUP,
    namespace: readEnv('NACOS_NAMESPACE') ?? '',
    username: readEnv('NACOS_USERNAME') ?? devCredentials.username,
    password: readEnv('NACOS_PASSWORD') ?? devCredentials.password,
  }
}

/** 使用账号登录，换取访问令牌；rnacos 未开启鉴权时返回 undefined */
async function loginNacos(options: INacosConfigOptions): Promise<INacosLoginResult | undefined> {
  if (!options.username || !options.password) {
    return undefined
  }

  const response = await fetch(`${options.url}/nacos/v1/auth/login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      username: options.username,
      password: options.password,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })

  if (!response.ok) {
    throw new Error(`[config] Nacos 登录失败：HTTP ${response.status}（${options.url}）`)
  }

  const body = await response.json() as { accessToken?: string, tokenTtl?: number }

  if (!body.accessToken || body.accessToken === 'AUTH_DISABLED') {
    return undefined
  }

  return {
    accessToken: body.accessToken,
    // 默认按 1 小时处理
    tokenTtl: body.tokenTtl ?? 3600,
  }
}

/**
 * 创建 Nacos 配置客户端。
 *
 * 长轮询、断线重连、本地快照都由 SDK 负责，业务侧不再手写监听协议。
 * 开启鉴权时先登录，把 accessToken 作为请求头注入 SDK；调用方负责在退出时 `close()`。
 */
export async function createNacosClient(options: INacosConfigOptions): Promise<INacosClientHandle> {
  const url = new URL(options.url)
  const auth = await loginNacos(options)

  const client = new NacosConfigClient({
    serverAddr: url.host,
    ssl: url.protocol === 'https:',
    namespace: options.namespace,
    requestTimeout: REQUEST_TIMEOUT_MS,
    cacheDir: CACHE_DIR,
    ...(auth
      ? {
          identityKey: 'accessToken',
          identityValue: auth.accessToken,
        }
      : {}),
  })

  return {
    client,
    // token 过期前 5 分钟刷新
    refreshAfterMs: auth
      ? Math.max(60_000, (auth.tokenTtl - 300) * 1000)
      : undefined,
  }
}

/** 读取 Nacos 上的配置文本，失败时抛出带 dataId / group 的错误 */
export async function fetchNacosConfig(
  client: NacosConfigClient,
  options: INacosConfigOptions,
): Promise<string> {
  try {
    const content = await client.getConfig(options.dataId, options.group)

    if (!content || !content.trim()) {
      throw new Error(`[config] Nacos 配置为空：dataId=${options.dataId} group=${options.group}`)
    }

    return content
  }
  catch (error) {
    if (error instanceof Error && error.message.startsWith('[config]')) {
      throw error
    }

    throw new Error(
      `[config] 读取 Nacos 配置失败（${options.url} dataId=${options.dataId}）：${(error as Error).message}`,
      { cause: error },
    )
  }
}

/** 解析 YAML 配置，顶层必须是对象 */
export function parseNacosConfig(content: string): Record<string, unknown> {
  const parsed = parse(content)

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new TypeError('[config] Nacos 配置必须是 YAML 对象')
  }

  return parsed as Record<string, unknown>
}

/** 发布配置，供 `pnpm nacos:seed` 初始化配置中心 */
export async function publishNacosConfig(options: INacosConfigOptions, content: string): Promise<void> {
  const { client } = await createNacosClient(options)

  try {
    const published = await client.publishSingle(options.dataId, options.group, content, { type: 'yaml' })

    if (!published) {
      throw new Error(`[config] 发布 Nacos 配置失败：dataId=${options.dataId} group=${options.group}`)
    }
  }
  finally {
    client.close()
  }
}

/**
 * 订阅 Nacos 配置变更。
 *
 * SDK 内部维护长轮询与 MD5 比对，只在内容真正变化时回调；
 * 首次同步拿到的内容与 `initialContent` 相同，会直接跳过。
 * 开启鉴权时按 token 有效期自动重建客户端并重新订阅；`close()` 停止刷新与订阅。
 */
export function watchNacosConfig(
  handle: INacosClientHandle,
  options: INacosConfigOptions,
  initialContent: string,
  onChange: (content: string) => void | Promise<void>,
  onError: (error: Error) => void,
): INacosConfigWatcher {
  let { client, refreshAfterMs } = handle
  let content = initialContent
  let closed = false
  let refreshTimer: ReturnType<typeof setTimeout> | undefined

  /** 绑定监听；token 刷新后会换到新客户端 */
  function subscribe(target: NacosConfigClient) {
    target.on?.('error', (error: Error) => onError(error))
    target.subscribe({
      dataId: options.dataId,
      group: options.group,
    }, (nextContent: string) => {
      if (nextContent === content) {
        return
      }

      // 监听回调由 SDK 异步触发，异常不能再抛回 SDK；失败时保留旧快照
      Promise.resolve()
        .then(() => onChange(nextContent))
        .then(() => {
          content = nextContent
        })
        .catch(onError)
    })
  }

  function scheduleRefresh() {
    if (!refreshAfterMs || closed) {
      return
    }

    refreshTimer = setTimeout(refresh, refreshAfterMs)
    // 不因刷新定时器阻止进程退出
    refreshTimer.unref?.()
  }

  async function refresh() {
    if (closed) {
      return
    }

    try {
      const next = await createNacosClient(options)
      subscribe(next.client)

      const previous = client
      client = next.client
      refreshAfterMs = next.refreshAfterMs
      previous.close()
      scheduleRefresh()
    }
    catch (error) {
      onError(error as Error)
      // token 可能已过期，尽快重试刷新
      refreshTimer = setTimeout(refresh, 60_000)
      refreshTimer.unref?.()
    }
  }

  subscribe(client)
  scheduleRefresh()

  return {
    close: () => {
      closed = true

      if (refreshTimer) {
        clearTimeout(refreshTimer)
      }

      client.close()
    },
  }
}
