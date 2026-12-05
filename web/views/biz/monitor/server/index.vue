<script setup lang="ts">
/**
 * 服务器监控页：展示当前服务节点的系统、进程、Redis 与 MySQL 运行指标。
 * 数据为手动刷新实时采集，不做轮询。
 */
import type { IFindMonitorServerInfoResDto } from '~web/apis/globals'
import { Icon } from '@iconify/vue'
import dayjs from 'dayjs'
import { computed, onMounted, ref } from 'vue'

const loading = ref(false)
const info = ref<IFindMonitorServerInfoResDto | null>(null)
const updatedAt = ref<number>()

const updatedAtText = computed(() => (updatedAt.value
  ? dayjs(updatedAt.value).format('YYYY-MM-DD HH:mm:ss')
  : '-'))

/** 按 1024 进制把字节数换算为带单位的可读文本 */
function formatBytes(bytes?: number) {
  if (bytes == null) {
    return '-'
  }

  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let index = 0

  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index++
  }

  return `${index === 0
    ? value
    : value.toFixed(1)} ${units[index]}`
}

/** 把秒数换算为「天/小时/分钟」，不足一天时省略天数 */
function formatDuration(seconds?: number) {
  if (seconds == null) {
    return '-'
  }

  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const parts: string[] = []

  if (days > 0) {
    parts.push(`${days} 天`)
  }
  if (days > 0 || hours > 0) {
    parts.push(`${hours} 小时`)
  }
  parts.push(`${minutes} 分钟`)

  return parts.join(' ')
}

/** 计算百分比：保留一位小数，并限制不超过 100 */
function toPercent(used?: number, total?: number) {
  if (!used || !total) {
    return 0
  }

  return Math.min(100, Math.round((used / total) * 1000) / 10)
}

const memoryPercent = computed(() => {
  const os = info.value?.os
  return os
    ? toPercent(os.totalMemory - os.freeMemory, os.totalMemory)
    : 0
})

const heapPercent = computed(() => {
  const memory = info.value?.process.memoryUsage
  return memory
    ? toPercent(memory.heapUsed, memory.heapTotal)
    : 0
})

const redisMemoryPercent = computed(() => {
  const redis = info.value?.redis
  return redis && redis.maxMemory > 0
    ? toPercent(redis.usedMemory, redis.maxMemory)
    : 0
})

/** 拉取服务节点指标，并记录本次成功刷新的时间用于页面展示 */
async function load() {
  loading.value = true
  try {
    info.value = await Apis.MonitorServer.info()
    updatedAt.value = Date.now()
  }
  finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="server-monitor">
    <el-card shadow="never">
      <div class="toolbar">
        <span class="hint">数据实时采集自当前服务节点</span>
        <div class="actions">
          <span class="updated-at">更新时间：{{ updatedAtText }}</span>
          <el-button type="primary" :loading="loading" @click="load">
            <template #icon>
              <Icon icon="ep:refresh" />
            </template>
            {{ '刷新' }}
          </el-button>
        </div>
      </div>
    </el-card>
    <el-row v-if="info" :gutter="16">
      <el-col :xs="24" :md="12" :xl="6">
        <el-card shadow="never" class="metric-card">
          <template #header>
            <div class="card-header">
              <Icon icon="ep:monitor" />
              <span>服务器信息</span>
            </div>
          </template>
          <el-descriptions :column="1">
            <el-descriptions-item label="主机名">
              {{ info.os.hostname }}
            </el-descriptions-item>
            <el-descriptions-item label="操作系统">
              {{ info.os.platform }} {{ info.os.release }}
            </el-descriptions-item>
            <el-descriptions-item label="CPU 架构">
              {{ info.os.arch }}
            </el-descriptions-item>
            <el-descriptions-item label="CPU 核心数">
              {{ info.os.cpuCount }} 核
            </el-descriptions-item>
            <el-descriptions-item label="平均负载">
              {{ info.os.loadAvg.map(v => v.toFixed(2)).join(' / ') }}
            </el-descriptions-item>
            <el-descriptions-item label="运行时长">
              {{ formatDuration(info.os.uptime) }}
            </el-descriptions-item>
            <el-descriptions-item label="物理内存">
              {{ formatBytes(info.os.totalMemory) }}
            </el-descriptions-item>
            <el-descriptions-item label="内存使用率">
              <div class="progress-item">
                <el-progress :percentage="memoryPercent" :stroke-width="8" :show-text="false" />
                <span>{{ memoryPercent }}%（空闲 {{ formatBytes(info.os.freeMemory) }}）</span>
              </div>
            </el-descriptions-item>
          </el-descriptions>
        </el-card>
      </el-col>
      <el-col :xs="24" :md="12" :xl="6">
        <el-card shadow="never" class="metric-card">
          <template #header>
            <div class="card-header">
              <Icon icon="ep:cpu" />
              <span>进程信息</span>
            </div>
          </template>
          <el-descriptions :column="1">
            <el-descriptions-item label="进程号">
              {{ info.process.pid }}
            </el-descriptions-item>
            <el-descriptions-item label="Node 版本">
              {{ info.process.nodeVersion }}
            </el-descriptions-item>
            <el-descriptions-item label="运行时长">
              {{ formatDuration(info.process.uptime) }}
            </el-descriptions-item>
            <el-descriptions-item label="常驻内存">
              {{ formatBytes(info.process.memoryUsage.rss) }}
            </el-descriptions-item>
            <el-descriptions-item label="堆内存">
              <div class="progress-item">
                <el-progress :percentage="heapPercent" :stroke-width="8" :show-text="false" />
                <span>
                  {{ formatBytes(info.process.memoryUsage.heapUsed) }} / {{ formatBytes(info.process.memoryUsage.heapTotal) }}
                </span>
              </div>
            </el-descriptions-item>
            <el-descriptions-item label="外部内存">
              {{ formatBytes(info.process.memoryUsage.external) }}
            </el-descriptions-item>
            <el-descriptions-item label="ArrayBuffer">
              {{ formatBytes(info.process.memoryUsage.arrayBuffers) }}
            </el-descriptions-item>
          </el-descriptions>
        </el-card>
      </el-col>
      <el-col :xs="24" :md="12" :xl="6">
        <el-card shadow="never" class="metric-card">
          <template #header>
            <div class="card-header">
              <Icon icon="ep:data-line" />
              <span>Redis 信息</span>
            </div>
          </template>
          <el-descriptions :column="1">
            <el-descriptions-item label="版本">
              {{ info.redis.version }}
            </el-descriptions-item>
            <el-descriptions-item label="模式 / 角色">
              {{ info.redis.mode }} / {{ info.redis.role }}
            </el-descriptions-item>
            <el-descriptions-item label="运行时长">
              {{ formatDuration(info.redis.uptime) }}
            </el-descriptions-item>
            <el-descriptions-item label="已连接客户端">
              {{ info.redis.connectedClients }}
            </el-descriptions-item>
            <el-descriptions-item label="已用内存">
              <div v-if="info.redis.maxMemory > 0" class="progress-item">
                <el-progress :percentage="redisMemoryPercent" :stroke-width="8" :show-text="false" />
                <span>{{ formatBytes(info.redis.usedMemory) }} / {{ formatBytes(info.redis.maxMemory) }}</span>
              </div>
              <span v-else>{{ formatBytes(info.redis.usedMemory) }}（峰值 {{ formatBytes(info.redis.usedMemoryPeak) }}）</span>
            </el-descriptions-item>
            <el-descriptions-item label="键数量">
              {{ info.redis.keys.toLocaleString() }}
            </el-descriptions-item>
            <el-descriptions-item label="每秒操作数">
              {{ info.redis.opsPerSec.toLocaleString() }}
            </el-descriptions-item>
            <el-descriptions-item label="累计命令数">
              {{ info.redis.totalCommands.toLocaleString() }}
            </el-descriptions-item>
            <el-descriptions-item label="命中率">
              {{ (info.redis.hitRate * 100).toFixed(1) }}%
            </el-descriptions-item>
          </el-descriptions>
        </el-card>
      </el-col>
      <el-col :xs="24" :md="12" :xl="6">
        <el-card shadow="never" class="metric-card">
          <template #header>
            <div class="card-header">
              <Icon icon="ep:coin" />
              <span>MySQL 信息</span>
            </div>
          </template>
          <el-descriptions :column="1">
            <el-descriptions-item label="版本">
              {{ info.mysql.version }}
            </el-descriptions-item>
            <el-descriptions-item label="运行时长">
              {{ formatDuration(info.mysql.uptime) }}
            </el-descriptions-item>
            <el-descriptions-item label="当前连接">
              {{ info.mysql.threadsConnected }} / {{ info.mysql.maxConnections }}
            </el-descriptions-item>
            <el-descriptions-item label="活动线程">
              {{ info.mysql.threadsRunning }}
            </el-descriptions-item>
            <el-descriptions-item label="累计查询数">
              {{ info.mysql.queries.toLocaleString() }}
            </el-descriptions-item>
            <el-descriptions-item label="慢查询数">
              {{ info.mysql.slowQueries.toLocaleString() }}
            </el-descriptions-item>
            <el-descriptions-item label="缓冲池大小">
              {{ formatBytes(info.mysql.bufferPoolSize) }}
            </el-descriptions-item>
            <el-descriptions-item label="数据大小">
              {{ formatBytes(info.mysql.databaseSize) }}
            </el-descriptions-item>
          </el-descriptions>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<style scoped>
.server-monitor {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.hint {
  color: var(--el-text-color-secondary);
}

.actions {
  display: flex;
  gap: 16px;
  align-items: center;
}

.updated-at {
  color: var(--el-text-color-regular);
}

.metric-card {
  margin-bottom: 16px;
}

.card-header {
  display: flex;
  gap: 8px;
  align-items: center;
  font-weight: 600;
}

.progress-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
}
</style>
