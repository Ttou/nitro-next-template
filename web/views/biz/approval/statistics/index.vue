<script setup lang="ts">
/**
 * 审批效率统计：按提交时间范围查看总览、模板维度与节点维度的处理量与平均耗时。
 */
import type { FindApprovalStatisticsResDto } from '~web/apis/globals'
import dayjs from 'dayjs'
import { computed, onMounted, ref } from 'vue'

const loading = ref(false)
const range = ref<[string, string] | null>(null)
const statistics = ref<FindApprovalStatisticsResDto | null>(null)

/** 总览卡片：数量与耗时分开展示，避免表格首屏信息过密 */
const summaryCards = computed(() => {
  const summary = statistics.value?.summary

  return [
    { key: 'total', label: '审批单总数', value: summary?.total ?? 0 },
    { key: 'approved', label: '已通过', value: summary?.approved ?? 0 },
    { key: 'rejected', label: '已驳回', value: summary?.rejected ?? 0 },
    { key: 'pending', label: '审批中', value: summary?.pending ?? 0 },
    { key: 'approvalRate', label: '通过率', value: `${summary?.approvalRate ?? 0}%` },
    { key: 'avgDuration', label: '平均办结时长', value: `${summary?.avgDurationHours ?? 0} 小时` },
  ]
})

/** 查询统计：日期区间按自然日展开，结束日取当天 23:59:59 */
async function load() {
  loading.value = true

  try {
    statistics.value = await Apis.ApprovalStatistics.summary({
      data: {
        beginTime: range.value?.[0]
          ? dayjs(range.value[0]).startOf('day').toISOString()
          : undefined,
        endTime: range.value?.[1]
          ? dayjs(range.value[1]).endOf('day').toISOString()
          : undefined,
      },
    })
  }
  finally {
    loading.value = false
  }
}

function reset() {
  range.value = null
  load()
}

onMounted(load)
</script>

<template>
  <div v-loading="loading" class="approval-statistics">
    <el-card shadow="never">
      <div class="filter-bar">
        <span class="filter-label">提交时间</span>
        <el-date-picker
          v-model="range"
          type="daterange"
          value-format="YYYY-MM-DD"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          style="width: 260px"
        />
        <el-button type="primary" @click="load">
          查询
        </el-button>
        <el-button @click="reset">
          重置
        </el-button>
      </div>
    </el-card>

    <el-row :gutter="16">
      <el-col v-for="card in summaryCards" :key="card.key" :xs="12" :sm="8" :lg="4">
        <el-card shadow="never" class="summary-card">
          <div class="summary-value">
            {{ card.value }}
          </div>
          <div class="summary-label">
            {{ card.label }}
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-card shadow="never">
      <template #header>
        <span>模板维度</span>
      </template>
      <el-table :data="statistics?.byTemplate ?? []" size="small">
        <el-table-column prop="templateName" label="模板" min-width="200" show-overflow-tooltip />
        <el-table-column prop="total" label="审批单" width="100" align="center" />
        <el-table-column prop="approved" label="已通过" width="100" align="center" />
        <el-table-column prop="rejected" label="已驳回" width="100" align="center" />
        <el-table-column prop="pending" label="审批中" width="100" align="center" />
        <el-table-column prop="canceled" label="已撤回" width="100" align="center" />
        <el-table-column label="平均办结时长" width="140" align="center">
          <template #default="{ row }">
            {{ row.avgDurationHours }} 小时
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <span>节点维度</span>
      </template>
      <el-table :data="statistics?.byNode ?? []" size="small">
        <el-table-column prop="templateName" label="模板" min-width="200" show-overflow-tooltip />
        <el-table-column label="节点" min-width="160">
          <template #default="{ row }">
            {{ row.nodeOrder }}. {{ row.nodeName }}
          </template>
        </el-table-column>
        <el-table-column prop="handledCount" label="已处理任务" width="120" align="center" />
        <el-table-column label="平均处理时长" width="140" align="center">
          <template #default="{ row }">
            {{ row.avgHandleHours }} 小时
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<style scoped>
.approval-statistics {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.filter-bar {
  display: flex;
  gap: 12px;
  align-items: center;
}

.filter-label {
  font-size: 14px;
  color: var(--el-text-color-regular);
}

.summary-card {
  margin-bottom: 16px;
  text-align: center;
}

.summary-value {
  font-size: 22px;
  font-weight: 600;
  line-height: 1.3;
}

.summary-label {
  margin-top: 4px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
</style>
