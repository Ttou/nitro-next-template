<script setup lang="ts">
/**
 * 服务器监控页：展示当前服务节点的系统、进程、Redis 与 MySQL 运行指标。
 * 数据为手动刷新实时采集，不做轮询。
 */
import type { FindMonitorServerInfoResDto } from '~web/apis/globals'
import { Icon } from '@iconify/vue'
import dayjs from 'dayjs'
import { computed, onMounted, ref } from 'vue'

type Tone = 'success' | 'warning' | 'danger'

/** 资源概览卡片：用量环 + 关键数值 */
interface OverviewMetric {
  key: string
  label: string
  icon: string
  percent: number
  tone: Tone
  caption: string
  value: string
  hint: string
}

/** 详情卡片的普通文本行或进度行 */
interface InfoRow {
  label: string
  value?: string
  mono?: boolean
  progress?: {
    percent: number
    tone: Tone
    text: string
  }
}

const TONE_COLOR: Record<Tone, string> = {
  success: 'var(--el-color-success)',
  warning: 'var(--el-color-warning)',
  danger: 'var(--el-color-danger)',
}

const loading = ref(false)
const info = ref<FindMonitorServerInfoResDto | null>(null)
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

/** 占用类指标越高越需要关注 */
function usageTone(percent: number): Tone {
  if (percent >= 85) {
    return 'danger'
  }
  if (percent >= 70) {
    return 'warning'
  }

  return 'success'
}

/** 命中率类指标越高越好，阈值与占用类相反 */
function hitRateTone(percent: number): Tone {
  if (percent >= 90) {
    return 'success'
  }
  if (percent >= 70) {
    return 'warning'
  }

  return 'danger'
}

function toneLabel(tone: Tone) {
  return {
    danger: '告警',
    success: '正常',
    warning: '偏高',
  }[tone]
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

const redisHitPercent = computed(() => {
  const redis = info.value?.redis
  return redis
    ? Math.round(redis.hitRate * 1000) / 10
    : 0
})

const mysqlConnectionPercent = computed(() => {
  const mysql = info.value?.mysql
  return mysql
    ? toPercent(mysql.threadsConnected, mysql.maxConnections)
    : 0
})

/** 顶部资源概览：内存、堆、Redis 命中率与 MySQL 连接 */
const overviewMetrics = computed<OverviewMetric[]>(() => {
  const os = info.value?.os
  const processInfo = info.value?.process
  const redis = info.value?.redis
  const mysql = info.value?.mysql

  if (!os || !processInfo || !redis || !mysql) {
    return []
  }

  return [
    {
      caption: '已用 / 总量',
      hint: `空闲 ${formatBytes(os.freeMemory)}`,
      icon: 'ep:histogram',
      key: 'memory',
      label: '物理内存',
      percent: memoryPercent.value,
      tone: usageTone(memoryPercent.value),
      value: `${formatBytes(os.totalMemory - os.freeMemory)} / ${formatBytes(os.totalMemory)}`,
    },
    {
      caption: '堆已用 / 已分配',
      hint: `常驻内存 ${formatBytes(processInfo.memoryUsage.rss)}`,
      icon: 'ep:box',
      key: 'heap',
      label: '进程堆内存',
      percent: heapPercent.value,
      tone: usageTone(heapPercent.value),
      value: `${formatBytes(processInfo.memoryUsage.heapUsed)} / ${formatBytes(processInfo.memoryUsage.heapTotal)}`,
    },
    {
      caption: '当前键数量',
      hint: `已用 ${formatBytes(redis.usedMemory)} · 峰值 ${formatBytes(redis.usedMemoryPeak)}`,
      icon: 'ep:data-line',
      key: 'redis',
      label: 'Redis 命中率',
      percent: redisHitPercent.value,
      tone: hitRateTone(redisHitPercent.value),
      value: redis.keys.toLocaleString(),
    },
    {
      caption: '连接 / 上限',
      hint: `活动线程 ${mysql.threadsRunning}`,
      icon: 'ep:connection',
      key: 'mysql',
      label: 'MySQL 连接',
      percent: mysqlConnectionPercent.value,
      tone: usageTone(mysqlConnectionPercent.value),
      value: `${mysql.threadsConnected} / ${mysql.maxConnections}`,
    },
  ]
})

const osRows = computed<InfoRow[]>(() => {
  const os = info.value?.os

  if (!os) {
    return []
  }

  return [
    { label: '主机名', mono: true, value: os.hostname },
    { label: '操作系统', value: `${os.platform} ${os.release}` },
    { label: 'CPU 架构', mono: true, value: os.arch },
    { label: 'CPU 核心数', value: `${os.cpuCount} 核` },
    {
      label: '系统运行时长',
      value: formatDuration(os.uptime),
    },
    {
      label: '平均负载',
      mono: true,
      value: os.loadAvg.map(value => value.toFixed(2)).join(' / '),
    },
    {
      label: '物理内存',
      progress: {
        percent: memoryPercent.value,
        text: `${formatBytes(os.totalMemory - os.freeMemory)} / ${formatBytes(os.totalMemory)}`,
        tone: usageTone(memoryPercent.value),
      },
    },
  ]
})

const processRows = computed<InfoRow[]>(() => {
  const processInfo = info.value?.process

  if (!processInfo) {
    return []
  }

  return [
    {
      label: '进程号',
      mono: true,
      value: String(processInfo.pid),
    },
    { label: 'Node 版本', mono: true, value: processInfo.nodeVersion },
    {
      label: '运行时长',
      value: formatDuration(processInfo.uptime),
    },
    {
      label: '常驻内存',
      value: formatBytes(processInfo.memoryUsage.rss),
    },
    {
      label: '堆内存',
      progress: {
        percent: heapPercent.value,
        text: `${formatBytes(processInfo.memoryUsage.heapUsed)} / ${formatBytes(processInfo.memoryUsage.heapTotal)}`,
        tone: usageTone(heapPercent.value),
      },
    },
    {
      label: '外部内存',
      value: formatBytes(processInfo.memoryUsage.external),
    },
    {
      label: 'ArrayBuffer',
      value: formatBytes(processInfo.memoryUsage.arrayBuffers),
    },
  ]
})

const redisRows = computed<InfoRow[]>(() => {
  const redis = info.value?.redis

  if (!redis) {
    return []
  }

  return [
    { label: '版本', mono: true, value: redis.version },
    { label: '模式 / 角色', value: `${redis.mode} / ${redis.role}` },
    {
      label: '运行时长',
      value: formatDuration(redis.uptime),
    },
    {
      label: '已连接客户端',
      value: String(redis.connectedClients),
    },
    redis.maxMemory > 0
      ? {
          label: '已用内存',
          progress: {
            percent: redisMemoryPercent.value,
            text: `${formatBytes(redis.usedMemory)} / ${formatBytes(redis.maxMemory)}`,
            tone: usageTone(redisMemoryPercent.value),
          },
        }
      : { label: '已用内存', value: `${formatBytes(redis.usedMemory)}（峰值 ${formatBytes(redis.usedMemoryPeak)}）` },
    {
      label: '键数量',
      value: redis.keys.toLocaleString(),
    },
    {
      label: '每秒操作数',
      value: redis.opsPerSec.toLocaleString(),
    },
    {
      label: '累计命令数',
      value: redis.totalCommands.toLocaleString(),
    },
    {
      label: '命中率',
      progress: {
        percent: redisHitPercent.value,
        text: `${redisHitPercent.value}%`,
        tone: hitRateTone(redisHitPercent.value),
      },
    },
  ]
})

const mysqlRows = computed<InfoRow[]>(() => {
  const mysql = info.value?.mysql

  if (!mysql) {
    return []
  }

  return [
    { label: '版本', mono: true, value: mysql.version },
    {
      label: '运行时长',
      value: formatDuration(mysql.uptime),
    },
    {
      label: '当前连接',
      progress: {
        percent: mysqlConnectionPercent.value,
        text: `${mysql.threadsConnected} / ${mysql.maxConnections}`,
        tone: usageTone(mysqlConnectionPercent.value),
      },
    },
    {
      label: '活动线程',
      value: String(mysql.threadsRunning),
    },
    {
      label: '累计查询数',
      value: mysql.queries.toLocaleString(),
    },
    {
      label: '慢查询数',
      value: mysql.slowQueries.toLocaleString(),
    },
    {
      label: '缓冲池大小',
      value: formatBytes(mysql.bufferPoolSize),
    },
    {
      label: '数据大小',
      value: formatBytes(mysql.databaseSize),
    },
  ]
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
  <div v-loading="loading" class="server-monitor">
    <section class="hero">
      <div class="hero-title">
        <span class="hero-icon">
          <Icon icon="ep:monitor" />
        </span>
        <div>
          <h2>服务监控</h2>
          <p>实时采集当前服务节点的系统、进程与中间件运行指标</p>
        </div>
      </div>
      <div class="hero-actions">
        <div class="updated">
          <span class="updated-label">最近更新</span>
          <strong class="updated-value">{{ updatedAtText }}</strong>
        </div>
        <el-button type="primary" :loading="loading" @click="load">
          <template #icon>
            <Icon icon="ep:refresh" />
          </template>
          刷新
        </el-button>
      </div>
    </section>

    <template v-if="info">
      <section>
        <header class="section-header">
          <h3>资源概览</h3>
          <span>关键资源占用与可用性</span>
        </header>
        <div class="overview-grid">
          <article v-for="metric in overviewMetrics" :key="metric.key" class="overview-card">
            <div class="overview-head">
              <span class="overview-icon" :class="`tone-${metric.tone}`">
                <Icon :icon="metric.icon" />
              </span>
              <span class="overview-label">{{ metric.label }}</span>
              <el-tag size="small" :type="metric.tone" round effect="light">
                {{ toneLabel(metric.tone) }}
              </el-tag>
            </div>
            <div class="overview-body">
              <el-progress
                type="dashboard"
                :percentage="metric.percent"
                :width="104"
                :stroke-width="8"
                :color="TONE_COLOR[metric.tone]"
              >
                <template #default>
                  <div class="gauge">
                    <span class="gauge-value">{{ metric.percent }}</span>
                    <span class="gauge-unit">%</span>
                  </div>
                </template>
              </el-progress>
              <div class="overview-meta">
                <span class="meta-caption">{{ metric.caption }}</span>
                <strong class="meta-value">{{ metric.value }}</strong>
                <span class="meta-hint">{{ metric.hint }}</span>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section>
        <header class="section-header">
          <h3>运行详情</h3>
          <span>服务器、进程与中间件指标</span>
        </header>
        <div class="details-grid">
          <el-card shadow="never" class="detail-card">
            <template #header>
              <div class="detail-header">
                <div class="detail-title">
                  <span class="detail-icon"><Icon icon="ep:monitor" /></span>
                  <span>服务器信息</span>
                </div>
                <el-tag size="small" type="info" effect="plain">
                  {{ info.os.platform }}
                </el-tag>
              </div>
            </template>
            <div class="info-list">
              <template v-for="row in osRows" :key="row.label">
                <div v-if="row.progress" class="info-row info-row--progress">
                  <div class="info-row-top">
                    <span class="info-label">{{ row.label }}</span>
                    <span class="info-progress-text">{{ row.progress.text }}</span>
                  </div>
                  <el-progress
                    :percentage="row.progress.percent"
                    :stroke-width="6"
                    :show-text="false"
                    :color="TONE_COLOR[row.progress.tone]"
                  />
                </div>
                <div v-else class="info-row">
                  <span class="info-label">{{ row.label }}</span>
                  <span class="info-value" :class="{ 'info-mono': row.mono }">{{ row.value }}</span>
                </div>
              </template>
            </div>
          </el-card>

          <el-card shadow="never" class="detail-card">
            <template #header>
              <div class="detail-header">
                <div class="detail-title">
                  <span class="detail-icon"><Icon icon="ep:cpu" /></span>
                  <span>进程信息</span>
                </div>
                <el-tag size="small" type="info" effect="plain">
                  {{ info.process.nodeVersion }}
                </el-tag>
              </div>
            </template>
            <div class="info-list">
              <template v-for="row in processRows" :key="row.label">
                <div v-if="row.progress" class="info-row info-row--progress">
                  <div class="info-row-top">
                    <span class="info-label">{{ row.label }}</span>
                    <span class="info-progress-text">{{ row.progress.text }}</span>
                  </div>
                  <el-progress
                    :percentage="row.progress.percent"
                    :stroke-width="6"
                    :show-text="false"
                    :color="TONE_COLOR[row.progress.tone]"
                  />
                </div>
                <div v-else class="info-row">
                  <span class="info-label">{{ row.label }}</span>
                  <span class="info-value" :class="{ 'info-mono': row.mono }">{{ row.value }}</span>
                </div>
              </template>
            </div>
          </el-card>

          <el-card shadow="never" class="detail-card">
            <template #header>
              <div class="detail-header">
                <div class="detail-title">
                  <span class="detail-icon"><Icon icon="ep:data-line" /></span>
                  <span>Redis 信息</span>
                </div>
                <el-tag size="small" type="info" effect="plain">
                  v{{ info.redis.version }}
                </el-tag>
              </div>
            </template>
            <div class="info-list">
              <template v-for="row in redisRows" :key="row.label">
                <div v-if="row.progress" class="info-row info-row--progress">
                  <div class="info-row-top">
                    <span class="info-label">{{ row.label }}</span>
                    <span class="info-progress-text">{{ row.progress.text }}</span>
                  </div>
                  <el-progress
                    :percentage="row.progress.percent"
                    :stroke-width="6"
                    :show-text="false"
                    :color="TONE_COLOR[row.progress.tone]"
                  />
                </div>
                <div v-else class="info-row">
                  <span class="info-label">{{ row.label }}</span>
                  <span class="info-value" :class="{ 'info-mono': row.mono }">{{ row.value }}</span>
                </div>
              </template>
            </div>
          </el-card>

          <el-card shadow="never" class="detail-card">
            <template #header>
              <div class="detail-header">
                <div class="detail-title">
                  <span class="detail-icon"><Icon icon="ep:coin" /></span>
                  <span>MySQL 信息</span>
                </div>
                <el-tag size="small" type="info" effect="plain">
                  v{{ info.mysql.version }}
                </el-tag>
              </div>
            </template>
            <div class="info-list">
              <template v-for="row in mysqlRows" :key="row.label">
                <div v-if="row.progress" class="info-row info-row--progress">
                  <div class="info-row-top">
                    <span class="info-label">{{ row.label }}</span>
                    <span class="info-progress-text">{{ row.progress.text }}</span>
                  </div>
                  <el-progress
                    :percentage="row.progress.percent"
                    :stroke-width="6"
                    :show-text="false"
                    :color="TONE_COLOR[row.progress.tone]"
                  />
                </div>
                <div v-else class="info-row">
                  <span class="info-label">{{ row.label }}</span>
                  <span class="info-value" :class="{ 'info-mono': row.mono }">{{ row.value }}</span>
                </div>
              </template>
            </div>
          </el-card>
        </div>
      </section>
    </template>

    <el-card v-else shadow="never">
      <el-skeleton :rows="10" animated />
    </el-card>
  </div>
</template>

<style scoped>
.server-monitor {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.hero {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: center;
  justify-content: space-between;

  padding: 20px 24px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;

  background: linear-gradient(135deg, var(--el-color-primary-light-9), var(--el-bg-color));
}

.hero-title {
  display: flex;
  gap: 14px;
  align-items: center;
}

.hero-icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;

  width: 44px;
  height: 44px;
  border-radius: 12px;

  font-size: 22px;
  color: var(--el-color-primary);

  background: var(--el-color-primary-light-9);
}

.hero-title h2 {
  font-size: 20px;
  font-weight: 600;
  line-height: 1.2;
}

.hero-title p {
  margin-top: 6px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.hero-actions {
  display: flex;
  gap: 20px;
  align-items: center;
}

.updated {
  display: flex;
  flex-direction: column;
  gap: 2px;
  text-align: right;
}

.updated-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.updated-value {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  font-weight: 500;
}

.section-header {
  display: flex;
  gap: 12px;
  align-items: baseline;
  margin-bottom: 12px;
}

.section-header h3 {
  font-size: 15px;
  font-weight: 600;
}

.section-header span {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.overview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 16px;
}

.overview-card {
  padding: 18px 20px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;

  background: var(--el-bg-color);

  transition: box-shadow 0.2s, transform 0.2s;
}

.overview-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--el-box-shadow-light);
}

.overview-head {
  display: flex;
  gap: 10px;
  align-items: center;
}

.overview-icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;

  width: 30px;
  height: 30px;
  border-radius: 8px;

  font-size: 16px;
}

.tone-success {
  color: var(--el-color-success);
  background: var(--el-color-success-light-9);
}

.tone-warning {
  color: var(--el-color-warning);
  background: var(--el-color-warning-light-9);
}

.tone-danger {
  color: var(--el-color-danger);
  background: var(--el-color-danger-light-9);
}

.overview-label {
  flex: 1;
  min-width: 0;
  font-size: 14px;
  font-weight: 600;
}

.overview-body {
  display: flex;
  gap: 16px;
  align-items: center;
  margin-top: 12px;
}

.gauge {
  display: flex;
  align-items: baseline;
  justify-content: center;
  color: var(--el-text-color-primary);
}

.gauge-value {
  font-size: 22px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.gauge-unit {
  margin-left: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.overview-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.meta-caption {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.meta-value {
  overflow: hidden;

  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.details-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
  gap: 16px;
}

.detail-card {
  border-radius: 12px;
}

.detail-header {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.detail-title {
  display: flex;
  gap: 8px;
  align-items: center;
  font-weight: 600;
}

.detail-icon {
  display: flex;
  color: var(--el-color-primary);
}

.info-list {
  display: flex;
  flex-direction: column;
}

.info-row {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: space-between;

  padding: 9px 0;
  border-bottom: 1px dashed var(--el-border-color-lighter);
}

.info-row:last-child {
  border-bottom: none;
}

.info-label {
  flex-shrink: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.info-value {
  min-width: 0;

  font-size: 13px;
  font-weight: 500;
  text-align: right;
  overflow-wrap: anywhere;
}

.info-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
}

.info-row--progress {
  flex-direction: column;
  gap: 6px;
  align-items: stretch;
}

.info-row-top {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: space-between;
}

.info-progress-text {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-regular);
}
</style>
