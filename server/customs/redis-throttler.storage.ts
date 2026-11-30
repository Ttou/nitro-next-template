import type { ThrottlerStorage } from '@nestjs/throttler'
import type { RedisClient } from '~server/interfaces'
import { sharedConfig } from '~server/configs'

type ThrottlerStorageRecord = Awaited<ReturnType<ThrottlerStorage['increment']>>

/**
 * 原子完成计数、窗口写入与超限封禁
 *
 * 参数：ARGV[1] 窗口时长（毫秒）、ARGV[2] 上限、ARGV[3] 封禁时长（毫秒）
 * 返回：总请求数、窗口剩余秒数、是否封禁、封禁剩余秒数
 */
const INCREMENT_SCRIPT = `
local blockTtl = redis.call('PTTL', KEYS[2])
if blockTtl > 0 then
  return { tonumber(ARGV[2]) + 1, math.ceil(blockTtl / 1000), 1, math.ceil(blockTtl / 1000) }
end

local hits = redis.call('INCR', KEYS[1])
if hits == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
local limit = tonumber(ARGV[2])

if hits > limit then
  redis.call('SET', KEYS[2], '1', 'PX', ARGV[3])
  redis.call('DEL', KEYS[1])
  return { hits, math.ceil(ttl / 1000), 1, math.ceil(tonumber(ARGV[3]) / 1000) }
end

return { hits, math.ceil(ttl / 1000), 0, 0 }
`

/**
 * @nestjs/throttler 的 Redis 存储实现
 *
 * 让限流计数在多实例间共享，避免默认内存存储只在单实例内生效。
 */
export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(
    private readonly redis: RedisClient,
  ) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    _throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const keyPrefix = [sharedConfig.appName ?? 'app', 'throttle', key].join(':')
    const hitsKey = `${keyPrefix}:hits`
    const blockKey = `${keyPrefix}:block`
    const result = await this.redis.eval(
      INCREMENT_SCRIPT,
      2,
      hitsKey,
      blockKey,
      ttl,
      limit,
      blockDuration,
    ) as [number, number, number, number]

    const [totalHits, timeToExpire, isBlocked, timeToBlockExpire] = result.map(Number)

    return {
      totalHits,
      timeToExpire,
      isBlocked: isBlocked === 1,
      timeToBlockExpire,
    }
  }
}
