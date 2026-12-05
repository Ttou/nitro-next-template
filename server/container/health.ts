/**
 * 依赖就绪检查
 *
 * 与组件生命周期分开：awilix-manager 只托管 `asyncInit` / `asyncDispose`，
 * 启动期连通性检查放在各组件的 `asyncInit` 里（失败即回滚）；
 * 这里负责运行期反复调用的就绪检查，供 `/health/ready` 与编排层使用。
 */
import { HeadBucketCommand } from '@aws-sdk/client-s3'
import { sql } from 'drizzle-orm'
import { Database } from '../core/database'
import { ObjectStorage } from '../core/object-storage'
import { RedisClient } from '../core/redis'
import { resolve, state } from './registry'

/** 单个依赖检查超时：编排层按秒级轮询，必须快速返回 */
const READY_CHECK_TIMEOUT_MS = 2_000

interface DependencyCheck {
  key: string
  run: () => Promise<unknown>
}

function withTimeout(promise: Promise<unknown>, timeoutMs: number, label: string): Promise<unknown> {
  let timer: ReturnType<typeof setTimeout> | undefined

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label}超时（${timeoutMs}ms）`)), timeoutMs)
  })

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

/** 容器未就绪时不解析实例，直接视为不可用 */
export async function checkDependencies(): Promise<string[]> {
  if (state.current !== 'ready') {
    return ['container']
  }

  const checks: DependencyCheck[] = [
    {
      key: 'db',
      run: () => resolve(Database).client.execute(sql`select 1`),
    },
    {
      key: 'redis',
      run: () => resolve(RedisClient).client.ping(),
    },
    {
      key: 's3',
      run: () => resolve(ObjectStorage).client.send(new HeadBucketCommand({ Bucket: resolve(ObjectStorage).bucket })),
    },
  ]

  const results = await Promise.allSettled(checks.map(check => withTimeout(
    check.run(),
    READY_CHECK_TIMEOUT_MS,
    `${check.key} 健康检查`,
  )))

  return results.flatMap((result, index) => (result.status === 'rejected'
    ? [checks[index]!.key]
    : []))
}
