<script setup lang="ts">
/**
 * 消息中心页：分页查看通知公告，按全部/未读/已读筛选，支持查看详情与全部已读。
 */
import { Icon } from '@iconify/vue'
import dayjs from 'dayjs'
import { ElNotification } from 'element-plus'
import { computed, onMounted, ref } from 'vue'
import { NoticeTypeEnum } from '~shared/enums'
import { sanitizeHtml, toPayload } from '~web/utils'

defineOptions({
  name: 'InboxView',
})

interface INoticeItem {
  id: string
  noticeTitle: string
  noticeType: string
  noticeContent: string
  remark?: string | null
  createdAt: string
  isRead: boolean
}

type IReadTab = 'all' | 'unread' | 'read'

const typeLabelMap = new Map(NoticeTypeEnum.items.map(item => [item.value, item.label]))

const activeTab = ref<IReadTab>('all')
const loading = ref(false)
const page = ref(1)
const pageSize = ref(10)
const total = ref(0)
const unreadTotal = ref(0)
const notices = ref<INoticeItem[]>([])
const detailVisible = ref(false)
const current = ref<INoticeItem>()

// 未读 tab 的文案会随未读数量变化
const tabs = computed(() => [
  { label: '全部', name: 'all' },
  { label: `未读${unreadTotal.value > 0
    ? ` (${unreadTotal.value})`
    : ''}`, name: 'unread' },
  { label: '已读', name: 'read' },
])

/** 按当前 tab 映射 isRead 条件查询，并同步总数与未读数 */
async function load() {
  try {
    loading.value = true

    const res = await Apis.CurrentUserNotices.findPage({
      data: toPayload({
        page: page.value,
        pageSize: pageSize.value,
        ...(activeTab.value === 'unread'
          ? { isRead: false }
          : activeTab.value === 'read'
            ? { isRead: true }
            : {}),
      }),
    })

    notices.value = res.data
    total.value = res.total
    unreadTotal.value = res.unreadTotal
  }
  catch {}
  finally {
    loading.value = false
  }
}

function handleTabChange() {
  page.value = 1
  load()
}

function handlePageChange(value: number) {
  page.value = value
  load()
}

function formatTime(value: string) {
  return dayjs(value).format('YYYY-MM-DD HH:mm')
}

/** 标记指定通知为已读；在未读 tab 下需重新加载以移除已读项 */
async function markRead(items: INoticeItem[]) {
  const unreadItems = items.filter(item => !item.isRead)

  if (unreadItems.length === 0) {
    return
  }

  try {
    const res = await Apis.CurrentUserNotices.read({
      data: {
        ids: unreadItems.map(item => item.id),
      },
    })

    unreadItems.forEach((item) => {
      item.isRead = true
    })
    unreadTotal.value = res.unreadTotal

    if (activeTab.value === 'unread') {
      load()
    }
  }
  catch {}
}

/** 打开详情的同时异步标记已读，不阻塞弹窗展示 */
function openDetail(item: INoticeItem) {
  current.value = item
  detailVisible.value = true

  void markRead([item])
}

/** 一键全部已读，成功后刷新列表以同步各 tab 的状态 */
async function markAllRead() {
  try {
    const res = await Apis.CurrentUserNotices.read({
      data: {
        all: true,
      },
    })

    unreadTotal.value = res.unreadTotal

    ElNotification.success({
      title: '通知',
      message: '已全部标记为已读',
    })

    load()
  }
  catch {}
}

onMounted(load)
</script>

<template>
  <div class="auto-page">
    <el-card shadow="never">
      <div class="inbox__header">
        <div>
          <div class="inbox__title">
            消息中心
          </div>
          <div class="inbox__subtitle">
            共 {{ total }} 条通知，{{ unreadTotal }} 条未读
          </div>
        </div>
        <el-button type="primary" :disabled="unreadTotal === 0" @click="markAllRead">
          <template #icon>
            <Icon icon="ep:check" />
          </template>
          全部已读
        </el-button>
      </div>

      <el-tabs v-model="activeTab" @tab-change="handleTabChange">
        <el-tab-pane
          v-for="tab in tabs"
          :key="tab.name"
          :label="tab.label"
          :name="tab.name"
        />
      </el-tabs>

      <div v-loading="loading" class="inbox__list">
        <div v-if="!loading && notices.length === 0" class="inbox__empty">
          <el-empty description="暂无通知" />
        </div>
        <template v-else>
          <div
            v-for="item in notices"
            :key="item.id"
            class="inbox__item"
            :class="{ 'inbox__item--read': item.isRead }"
            @click="openDetail(item)"
          >
            <div class="inbox__item-main">
              <div class="inbox__item-title">
                <span v-if="!item.isRead" class="inbox__dot" />
                {{ item.noticeTitle }}
              </div>
              <div class="inbox__item-preview">
                {{ item.noticeContent.replace(/<[^>]*>/g, '').slice(0, 80) }}
              </div>
            </div>
            <div class="inbox__item-meta">
              <el-tag
                size="small"
                :type="item.noticeType === NoticeTypeEnum.ANNOUNCEMENT ? 'success' : 'info'"
              >
                {{ typeLabelMap.get(item.noticeType) ?? item.noticeType }}
              </el-tag>
              <span>{{ formatTime(item.createdAt) }}</span>
            </div>
          </div>
        </template>
      </div>

      <el-pagination
        v-if="total > pageSize"
        class="inbox__pagination"
        layout="prev, pager, next"
        :current-page="page"
        :page-size="pageSize"
        :total="total"
        @current-change="handlePageChange"
      />
    </el-card>

    <el-dialog v-model="detailVisible" :title="current?.noticeTitle" width="640px" append-to-body>
      <div class="inbox__detail">
        <div class="inbox__detail-meta">
          <el-tag :type="current?.noticeType === NoticeTypeEnum.ANNOUNCEMENT ? 'success' : 'info'">
            {{ typeLabelMap.get(current?.noticeType ?? '') ?? '' }}
          </el-tag>
          <span>{{ current ? formatTime(current.createdAt) : '' }}</span>
        </div>
        <div class="inbox__detail-content" v-html="sanitizeHtml(current?.noticeContent)" />
        <div v-if="current?.remark" class="inbox__detail-remark">
          备注：{{ current.remark }}
        </div>
      </div>
      <template #footer>
        <el-button @click="detailVisible = false">
          关闭
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.inbox__header {
  display: flex;
  align-items: center;
  justify-content: space-between;

  padding-bottom: 16px;
  border-bottom: 1px solid var(--el-border-color-lighter);

  .inbox__title {
    font-size: 18px;
    font-weight: 600;
  }

  .inbox__subtitle {
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.inbox__list {
  min-height: 200px;
}

.inbox__empty {
  padding: 40px 0;
}

.inbox__item {
  cursor: pointer;

  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: space-between;

  padding: 16px 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);

  transition: background-color 0.2s;

  &:hover {
    background: var(--el-fill-color-light);
  }

  .inbox__item-main {
    flex: 1;
    min-width: 0;
  }

  .inbox__item-title {
    display: flex;
    gap: 8px;
    align-items: center;

    font-size: 14px;
    font-weight: 500;
    color: var(--el-text-color-primary);
  }

  .inbox__item-preview {
    overflow: hidden;

    margin-top: 6px;

    font-size: 12px;
    color: var(--el-text-color-regular);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &--read {
    .inbox__item-title {
      color: var(--el-text-color-secondary);
    }

    .inbox__item-preview {
      color: var(--el-text-color-placeholder);
    }
  }

  .inbox__item-meta {
    display: flex;
    flex: none;
    gap: 12px;
    align-items: center;

    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.inbox__dot {
  flex: none;

  width: 6px;
  height: 6px;
  border-radius: 50%;

  background: var(--el-color-primary);
}

.inbox__pagination {
  justify-content: flex-end;
  margin-top: 16px;
}

.inbox__detail-meta {
  display: flex;
  gap: 12px;
  align-items: center;

  margin-bottom: 16px;

  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.inbox__detail-content {
  overflow: auto;

  min-height: 120px;
  max-height: 420px;
  padding: 16px;
  border-radius: 6px;

  font-size: 14px;
  line-height: 1.8;
  overflow-wrap: break-word;

  background: var(--el-fill-color-lighter);
}

.inbox__detail-content :deep(img) {
  max-width: 100%;
}

.inbox__detail-content :deep(p) {
  margin: 0 0 8px;
}

.inbox__detail-remark {
  margin-top: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
