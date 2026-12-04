import { createLogger } from './logger'

const logger = createLogger('infra')

/** 单个组件探活超时，避免连接异常时启动一直挂起 */
const PROBE_TIMEOUT_MS = 5_000

/**
 * 基础设施 provider：描述第三方组件如何创建、探活与关闭。
 * 创建函数本身要求幂等，registry 只缓存首次结果。
 */
export interface InfraProvider<T> {
  /** 日志与实例索引使用的名称 */
  name: string
  /** 执行顺序，越小越先创建、越晚关闭；相同值按注册顺序 */
  order?: number
  create: () => T | Promise<T>
  probe?: (value: T) => Promise<unknown>
  dispose?: (value: T) => Promise<void> | void
}

const instances = new Map<string, unknown>()

const providerModules = import.meta.glob<Record<string, unknown>>(
  '../infra/providers/*.ts',
  { eager: true },
)

function isProvider(value: unknown): value is InfraProvider<any> {
  return typeof value === 'object'
    && value !== null
    && 'name' in value
    && typeof (value as { create?: unknown }).create === 'function'
}

/** 按 `*Provider` 导出约定收集 infra/providers 下全部组件，新增组件无需集中登记 */
export function collectProviders(): InfraProvider<any>[] {
  return Object.values(providerModules)
    .flatMap(module => Object.entries(module))
    .filter(([name, value]) => name.endsWith('Provider') && isProvider(value))
    .map(([, value]) => value as InfraProvider<any>)
}

function byOrder(providers: InfraProvider<any>[]) {
  return [...providers].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
}

/** 取已初始化的实例；未执行 initInfra 时直接报错，避免隐式重复创建 */
export function resolveInfra<T>(provider: InfraProvider<T>): T {
  if (!instances.has(provider.name)) {
    throw new Error(`基础设施尚未初始化：${provider.name}`)
  }
  return instances.get(provider.name) as T
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`连接超时（${PROBE_TIMEOUT_MS}ms）`)),
      PROBE_TIMEOUT_MS,
    )
  })

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

interface ProbeFailure {
  name: string
  error: unknown
}

/**
 * 按 `order` 升序创建 provider 并并行探活。
 * 任一组件失败时先关闭已创建的实例，再抛出聚合错误终止启动。
 */
export async function initInfra(providers: InfraProvider<any>[]): Promise<void> {
  logger.info('开始初始化基础设施')

  const ordered = byOrder(providers)
  const created: InfraProvider<any>[] = []

  try {
    for (const provider of ordered) {
      instances.set(provider.name, await provider.create())
      created.push(provider)
    }
  }
  catch (error) {
    await disposeInfra(created)
    throw error
  }

  const results = await Promise.all(ordered.map(async (provider): Promise<ProbeFailure | undefined> => {
    if (!provider.probe) {
      logger.info(`${provider.name} 初始化成功`)
      return undefined
    }

    const startedAt = performance.now()

    try {
      await withTimeout(provider.probe(resolveInfra(provider)))
      logger.info(`${provider.name} 初始化成功 (${Math.round(performance.now() - startedAt)}ms)`)
      return undefined
    }
    catch (error) {
      logger.error({ err: error }, `${provider.name} 初始化失败`)
      return { name: provider.name, error }
    }
  }))

  const failures = results.filter((failure): failure is ProbeFailure => failure !== undefined)

  if (failures.length > 0) {
    await disposeInfra(providers)
    throw new AggregateError(
      failures.map(failure => failure.error),
      `基础设施初始化失败：${failures.map(failure => failure.name).join('、')}`,
    )
  }

  logger.info('基础设施初始化完成')
}

/** 按 `order` 逆序关闭，单个组件失败只记录日志，不阻断其余组件 */
export async function disposeInfra(providers: InfraProvider<any>[]): Promise<void> {
  for (const provider of byOrder(providers).reverse()) {
    if (!provider.dispose || !instances.has(provider.name)) {
      continue
    }

    try {
      await provider.dispose(instances.get(provider.name))
    }
    catch (error) {
      logger.warn({ err: error }, `${provider.name} 关闭失败`)
    }
    finally {
      instances.delete(provider.name)
    }
  }
}
