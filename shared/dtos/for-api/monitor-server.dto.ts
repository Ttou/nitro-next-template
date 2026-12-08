import { ApiProperty } from '@nestjs/swagger'

/**
 * 服务器信息
 */
class MonitorServerOsDto {
  @ApiProperty({ description: '主机名' })
  hostname!: string

  @ApiProperty({ description: '操作系统' })
  platform!: string

  @ApiProperty({ description: '系统版本' })
  release!: string

  @ApiProperty({ description: 'CPU 架构' })
  arch!: string

  @ApiProperty({ description: 'CPU 核心数', type: Number })
  cpuCount!: number

  @ApiProperty({
    description: '1 / 5 / 15 分钟平均负载',
    type: [Number],
  })
  loadAvg!: number[]

  @ApiProperty({ description: '系统已运行秒数', type: Number })
  uptime!: number

  @ApiProperty({ description: '物理内存总量（字节）', type: Number })
  totalMemory!: number

  @ApiProperty({ description: '空闲内存（字节）', type: Number })
  freeMemory!: number
}

/**
 * 进程内存占用
 */
class MonitorServerProcessMemoryDto {
  @ApiProperty({ description: '常驻内存（字节）', type: Number })
  rss!: number

  @ApiProperty({ description: '堆内存总量（字节）', type: Number })
  heapTotal!: number

  @ApiProperty({ description: '堆内存已用（字节）', type: Number })
  heapUsed!: number

  @ApiProperty({ description: '外部内存（字节）', type: Number })
  external!: number

  @ApiProperty({ description: 'ArrayBuffer 内存（字节）', type: Number })
  arrayBuffers!: number
}

/**
 * 进程信息
 */
class MonitorServerProcessDto {
  @ApiProperty({ description: '进程号', type: Number })
  pid!: number

  @ApiProperty({ description: 'Node 版本' })
  nodeVersion!: string

  @ApiProperty({ description: '进程已运行秒数', type: Number })
  uptime!: number

  @ApiProperty({
    description: '进程内存占用',
    type: () => MonitorServerProcessMemoryDto,
  })
  memoryUsage!: MonitorServerProcessMemoryDto
}

/**
 * Redis 信息
 */
class MonitorServerRedisDto {
  @ApiProperty({ description: 'Redis 版本' })
  version!: string

  @ApiProperty({ description: '运行模式' })
  mode!: string

  @ApiProperty({ description: '节点角色' })
  role!: string

  @ApiProperty({ description: '已运行秒数', type: Number })
  uptime!: number

  @ApiProperty({ description: '已连接客户端数', type: Number })
  connectedClients!: number

  @ApiProperty({ description: '已用内存（字节）', type: Number })
  usedMemory!: number

  @ApiProperty({ description: '峰值内存（字节）', type: Number })
  usedMemoryPeak!: number

  @ApiProperty({ description: '最大内存限制（字节），0 表示未限制', type: Number })
  maxMemory!: number

  @ApiProperty({ description: '当前库键数量', type: Number })
  keys!: number

  @ApiProperty({ description: '每秒操作数', type: Number })
  opsPerSec!: number

  @ApiProperty({ description: '累计执行命令数', type: Number })
  totalCommands!: number

  @ApiProperty({ description: '键命中率（0-1）', type: Number })
  hitRate!: number
}

/**
 * MySQL 信息
 */
class MonitorServerMysqlDto {
  @ApiProperty({ description: 'MySQL 版本' })
  version!: string

  @ApiProperty({ description: '已运行秒数', type: Number })
  uptime!: number

  @ApiProperty({ description: '当前连接数', type: Number })
  threadsConnected!: number

  @ApiProperty({ description: '活动线程数', type: Number })
  threadsRunning!: number

  @ApiProperty({ description: '最大连接数', type: Number })
  maxConnections!: number

  @ApiProperty({ description: '累计查询数', type: Number })
  queries!: number

  @ApiProperty({ description: '慢查询数', type: Number })
  slowQueries!: number

  @ApiProperty({ description: 'InnoDB 缓冲池大小（字节）', type: Number })
  bufferPoolSize!: number

  @ApiProperty({ description: '当前库数据大小（字节）', type: Number })
  databaseSize!: number
}

/**
 * 服务监控指标
 *
 * 只读聚合接口：服务器 / 进程 / Redis / MySQL 四块运行状态
 */
export class FindMonitorServerInfoResDto {
  @ApiProperty({
    description: '服务器信息',
    type: () => MonitorServerOsDto,
  })
  os!: MonitorServerOsDto

  @ApiProperty({
    description: '进程信息',
    type: () => MonitorServerProcessDto,
  })
  process!: MonitorServerProcessDto

  @ApiProperty({
    description: 'Redis 信息',
    type: () => MonitorServerRedisDto,
  })
  redis!: MonitorServerRedisDto

  @ApiProperty({
    description: 'MySQL 信息',
    type: () => MonitorServerMysqlDto,
  })
  mysql!: MonitorServerMysqlDto
}
