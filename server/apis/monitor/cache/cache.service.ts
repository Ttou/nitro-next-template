/**
 * 缓存监控服务：按前缀分页扫描 Redis 键、读取键值并批量删除。
 */
import type { FindMonitorCacheByKeyReqDto, FindMonitorCachePageReqDto, RemoveMonitorCacheReqDto } from '~shared/dtos'
import { BadRequestException, Injectable } from '@nestjs/common'
import { CacheRedisExtendService, CacheService } from '~nestjs-modules/cache'
import { ErrorEnum } from '~server/enums'

/** 缓存键浏览与清理 */
@Injectable()
export class MonitorCacheService {
  constructor(
    private cacheService: CacheService,
    private cacheRedisExtendService: CacheRedisExtendService,
  ) {}

  /** 按 `key` 前缀分页扫描缓存，`ttl` 返回毫秒级过期时间戳而非剩余秒数 */
  async findPage(dto: FindMonitorCachePageReqDto) {
    const { key, page, pageSize } = dto
    let pattern = this.cacheService.getKey(key ?? '*')

    // 确保模式以 :* 结尾
    if (!pattern.endsWith(':*')) {
      pattern += ':*'
    }

    const { data, ...rest } = await this.cacheRedisExtendService.page(pattern, page, pageSize)

    const cacheKeyPrefix = this.cacheService.getKey('')
    const items = data.map(item => ({
      key: item.key.replace(cacheKeyPrefix, ''),
      ttl: Date.now() + Number(item.ttl) * 1000,
    }))

    return {
      data: items,
      ...rest,
    }
  }

  /** 读取缓存值，键不存在时抛业务错误 */
  async findByKey(dto: FindMonitorCacheByKeyReqDto) {
    const { cacheKey } = dto

    const oldRecord = await this.cacheService.get(cacheKey)

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.CACHE_NOT_FOUND_ERROR))
    }

    return oldRecord
  }

  /** 按完整键名批量删除缓存 */
  async remove(dto: RemoveMonitorCacheReqDto) {
    const { keys } = dto

    await this.cacheService.deleteMany(keys)
  }

  async clear() {
    await this.cacheService.clear()
  }
}
