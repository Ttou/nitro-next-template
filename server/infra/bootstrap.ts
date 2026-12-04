import { HeadBucketCommand } from '@aws-sdk/client-s3'
import { sql } from 'drizzle-orm'
import { getBucket, getS3Client } from '~server/lib/s3/client'
import { db } from './db'
import { createLogger } from './logger'
import { redisClient } from './redis'

const logger = createLogger('infra')

/** 单个组件的探活超时，避免连接异常时启动一直挂起 */
const PROBE_TIMEOUT_MS = 5_000

interface InfraComponent {
  name: string
  probe: () => Promise<unknown>
}

/** 启动期必须可用的外部依赖，各执行一次真实请求验证连通性 */
const components: InfraComponent[] = [
  {
    name: 'MySQL',
    async probe() {
      await db.execute(sql`select 1`)
    },
  },
  {
    name: 'Redis',
    async probe() {
      await redisClient.ping()
    },
  },
  {
    name: 'S3',
    async probe() {
      await getS3Client().send(new HeadBucketCommand({
        Bucket: getBucket(),
      }))
    },
  },
]

function withTimeout(promise: Promise<unknown>): Promise<unknown> {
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
 * 启动期探活 MySQL、Redis 与对象存储。
 * 每个组件独立计时并记录成功/失败日志；全部结束后只要有一个失败就抛错终止启动。
 */
export async function initInfra(): Promise<void> {
  logger.info('开始初始化基础设施')

  const results = await Promise.all(components.map(async (component): Promise<ProbeFailure | undefined> => {
    const startedAt = performance.now()

    try {
      await withTimeout(component.probe())
      logger.info(`${component.name} 初始化成功 (${Math.round(performance.now() - startedAt)}ms)`)
      return undefined
    }
    catch (error) {
      logger.error({ err: error }, `${component.name} 初始化失败`)
      return { name: component.name, error }
    }
  }))

  const failures = results.filter((failure): failure is ProbeFailure => failure !== undefined)

  if (failures.length > 0) {
    throw new AggregateError(
      failures.map(failure => failure.error),
      `基础设施初始化失败：${failures.map(failure => failure.name).join('、')}`,
    )
  }

  logger.info('基础设施初始化完成')
}
