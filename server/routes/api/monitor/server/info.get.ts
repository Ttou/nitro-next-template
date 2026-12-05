import type { Database as DrizzleDatabase } from '~db/database'
import type { FindMonitorServerInfoResDto } from '~shared/dtos'
import { arch, cpus, freemem, hostname, loadavg, platform, release, uptime as systemUptime, totalmem } from 'node:os'
import process from 'node:process'
import { sql } from 'drizzle-orm'
import { defineHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { RedisClient } from '~server/container/infra/redis'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { openAPIResponses } from '~server/lib/openapi'
import { findMonitorServerInfoResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 解析 Redis `INFO` 的键值行；缓存命中率按 hits / (hits + misses) 计算 */
async function getRedisInfo() {
  const raw = await resolve(RedisClient).client.info()
  const fields = new Map<string, string>()

  for (const line of raw.split('\n')) {
    if (!line || line.startsWith('#')) {
      continue
    }

    const index = line.indexOf(':')

    if (index > 0) {
      fields.set(line.slice(0, index).trim(), line.slice(index + 1).trim())
    }
  }

  const num = (key: string) => Number(fields.get(key) ?? 0)
  const hits = num('keyspace_hits')
  const misses = num('keyspace_misses')

  return {
    version: fields.get('redis_version') ?? '-',
    mode: fields.get('redis_mode') ?? '-',
    role: fields.get('role') ?? '-',
    uptime: num('uptime_in_seconds'),
    connectedClients: num('connected_clients'),
    usedMemory: num('used_memory'),
    usedMemoryPeak: num('used_memory_peak'),
    maxMemory: num('maxmemory'),
    keys: await resolve(RedisClient).client.dbsize(),
    opsPerSec: num('instantaneous_ops_per_sec'),
    totalCommands: num('total_commands_processed'),
    hitRate: hits + misses > 0
      ? hits / (hits + misses)
      : 0,
  }
}

/** 一次性查询版本、连接数、查询量与库大小等 MySQL 全局状态 */
async function getMysqlInfo(database: DrizzleDatabase) {
  const [versionRows, variableRows, statusRows, sizeRows] = await Promise.all([
    database.execute<{ version: string }>(sql`SELECT VERSION() AS version`, 'objects'),
    database.execute<{ Variable_name: string, Value: string }>(sql`SHOW GLOBAL VARIABLES WHERE Variable_name IN ('max_connections', 'innodb_buffer_pool_size')`, 'objects'),
    database.execute<{ Variable_name: string, Value: string }>(sql`SHOW GLOBAL STATUS WHERE Variable_name IN ('Uptime', 'Threads_connected', 'Threads_running', 'Queries', 'Slow_queries')`, 'objects'),
    database.execute<{ bytes: string }>(sql`SELECT COALESCE(SUM(data_length + index_length), 0) AS bytes FROM information_schema.tables WHERE table_schema = DATABASE()`, 'objects'),
  ])

  const variables = new Map(variableRows.map(row => [
    row.Variable_name.toLowerCase(),
    row.Value,
  ]))
  const status = new Map(statusRows.map(row => [
    row.Variable_name.toLowerCase(),
    row.Value,
  ]))
  const stat = (key: string) => Number(status.get(key) ?? 0)

  return {
    version: versionRows[0]?.version ?? '-',
    uptime: stat('uptime'),
    threadsConnected: stat('threads_connected'),
    threadsRunning: stat('threads_running'),
    maxConnections: Number(variables.get('max_connections') ?? 0),
    queries: stat('queries'),
    slowQueries: stat('slow_queries'),
    bufferPoolSize: Number(variables.get('innodb_buffer_pool_size') ?? 0),
    databaseSize: Number(sizeRows[0]?.bytes ?? 0),
  }
}

/** 聚合 OS、进程、Redis 与 MySQL 指标，内存字段单位均为字节 */
export default defineHandler({
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_SERVER),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorServer_info',
      tags: ['MonitorServer'],
      summary: '查询服务器运行状态',
      responses: openAPIResponses(findMonitorServerInfoResSchema()),
    },
  },
  async handler() {
    const [redis, mysql] = await Promise.all([
      getRedisInfo(),
      getMysqlInfo(resolve(Database).client),
    ])
    const memoryUsage = process.memoryUsage()

    const result: FindMonitorServerInfoResDto = {
      os: {
        hostname: hostname(),
        platform: platform(),
        release: release(),
        arch: arch(),
        cpuCount: cpus().length,
        loadAvg: loadavg(),
        uptime: Math.round(systemUptime()),
        totalMemory: totalmem(),
        freeMemory: freemem(),
      },
      process: {
        pid: process.pid,
        nodeVersion: process.version,
        uptime: Math.round(process.uptime()),
        memoryUsage: {
          rss: memoryUsage.rss,
          heapTotal: memoryUsage.heapTotal,
          heapUsed: memoryUsage.heapUsed,
          external: memoryUsage.external,
          arrayBuffers: memoryUsage.arrayBuffers,
        },
      },
      redis,
      mysql,
    }

    return result
  },
})
