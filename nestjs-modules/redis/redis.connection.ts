import type { OnApplicationShutdown } from '@nestjs/common'
import { Redis } from 'ioredis'

/**
 * 应用统一的 Redis 连接。
 *
 * 继承 ioredis 的 `Redis`，调用方可直接按 `Redis` 类型注入；
 * 应用关闭时最后才断开，避免其他模块的清理逻辑还能用到连接。
 */
export class RedisConnection extends Redis implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await this.quit().catch(() => this.disconnect())
  }
}
