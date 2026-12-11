<script setup lang="ts">
/**
 * 通知公告铃铛
 *
 * 角标展示未读数，点开走马灯列表，点击条目即标记已读并弹窗展示详情（正文先过 DOMPurify）。
 * 通过 SSE 订阅服务端变更信号，收到后只重新拉取列表，保证多端一致。
 */
import type { CurrentUserFindNoticesResDto } from '~web/apis/globals'
import { Icon } from '@iconify/vue'
import dayjs from 'dayjs'
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { NoticeTypeEnum } from '~shared/enums'
import { useNoticeStream } from '~web/hooks'
import { sanitizeHtml } from '~web/utils'

defineOptions({
  name: 'NotificationBell',
})

type NoticeItem = CurrentUserFindNoticesResDto['data'][number]

const typeLabelMap = new Map(NoticeTypeEnum.items.map(item => [item.value, item.label]))

const router = useRouter()
const loading = ref(false)
const unreadTotal = ref(0)
const notices = ref<NoticeItem[]>([])
const popoverVisible = ref(false)
const previewVisible = ref(false)
const current = ref<NoticeItem>()

async function load() {
  try {
    loading.value = true

    const res = await Apis.CurrentUser.findNotices()

    notices.value = res.data
    unreadTotal.value = res.unreadTotal
  }
  catch {
    // 错误提示由请求拦截器统一处理
  }
  finally {
    loading.value = false
  }
}

function formatTime(value: string) {
  return dayjs(value).format('MM-DD HH:mm')
}

/** 标记指定条目为已读；只提交未读项，成功后本地同步角标，失败静默忽略 */
async function markRead(items: NoticeItem[]) {
  const unreadItems = items.filter(item => !item.isRead)

  if (unreadItems.length === 0) {
    return
  }

  try {
    const res = await Apis.CurrentUser.readNotices({
      data: {
        ids: unreadItems.map(item => item.id),
      },
    })

    unreadItems.forEach((item) => {
      item.isRead = true
    })
    unreadTotal.value = res.unreadTotal
  }
  catch {}
}

/** 一键全部已读，成功后把列表项与角标一并置为已读 */
async function markAllRead() {
  try {
    const res = await Apis.CurrentUser.readNotices({
      data: {
        all: true,
      },
    })

    notices.value.forEach((item) => {
      item.isRead = true
    })
    unreadTotal.value = res.unreadTotal
  }
  catch {}
}

/** 打开详情弹窗前先异步标记已读，不阻塞弹窗展示 */
function showPreview(item: NoticeItem) {
  void markRead([item])
  current.value = item
  popoverVisible.value = false
  previewVisible.value = true
}

function goInbox() {
  popoverVisible.value = false
  router.push('/inbox')
}

onMounted(load)

useNoticeStream({ onNotice: load })
</script>

<template>
  <el-popover
    v-model:visible="popoverVisible"
    placement="bottom-end"
    :width="360"
    trigger="click"
    @show="load"
  >
    <template #reference>
      <el-badge
        :value="unreadTotal"
        :max="99"
        :hidden="unreadTotal === 0"
        class="notification-bell"
      >
        <el-button text circle aria-label="通知公告">
          <Icon icon="ep:bell" />
        </el-button>
      </el-badge>
    </template>

    <div class="notification">
      <div class="notification__header">
        <span>通知公告</span>
        <el-button
          v-if="unreadTotal > 0"
          text
          size="small"
          type="primary"
          @click="markAllRead"
        >
          全部已读
        </el-button>
      </div>
      <div v-if="loading" class="notification__empty">
        加载中...
      </div>
      <div v-else-if="notices.length === 0" class="notification__empty">
        暂无通知公告
      </div>
      <el-scrollbar v-else max-height="320px">
        <div
          v-for="item in notices"
          :key="item.id"
          class="notification__item"
          :class="{ 'notification__item--read': item.isRead }"
          @click="showPreview(item)"
        >
          <div class="notification__title">
            <span v-if="!item.isRead" class="notification__dot" />
            {{ item.noticeTitle }}
          </div>
          <div class="notification__meta">
            <el-tag
              size="small"
              :type="item.noticeType === NoticeTypeEnum.ANNOUNCEMENT ? 'success' : 'info'"
            >
              {{ typeLabelMap.get(item.noticeType) ?? item.noticeType }}
            </el-tag>
            <span>{{ formatTime(item.createdAt) }}</span>
          </div>
        </div>
      </el-scrollbar>
      <div class="notification__footer">
        <el-link type="primary" underline="never" @click="goInbox">
          查看全部
        </el-link>
      </div>
    </div>
  </el-popover>

  <el-dialog
    v-model="previewVisible"
    :title="current?.noticeTitle"
    width="600px"
    append-to-body
  >
    <div class="notification__preview">
      <div class="notification__preview-meta">
        <el-tag :type="current?.noticeType === NoticeTypeEnum.ANNOUNCEMENT ? 'success' : 'info'">
          {{ typeLabelMap.get(current?.noticeType ?? '') ?? '' }}
        </el-tag>
        <span class="notification__preview-time">{{ current ? formatTime(current.createdAt) : '' }}</span>
      </div>
      <div class="notification__preview-content" v-html="sanitizeHtml(current?.noticeContent)" />
      <div v-if="current?.remark" class="notification__preview-remark">
        备注：{{ current.remark }}
      </div>
    </div>
    <template #footer>
      <el-button @click="previewVisible = false">
        关闭
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.notification-bell {
  /* 与待办角标保持同尺寸 */
  --el-badge-font-size: 10px;
  --el-badge-size: 16px;
  --el-badge-padding: 4px;
  --el-badge-radius: 8px;

  display: inline-flex;
}

.notification-bell :deep(.el-badge__content) {
  top: 6px;
  right: 10px;
  box-sizing: border-box;
  min-width: var(--el-badge-size);
}

.notification__header {
  display: flex;
  align-items: center;
  justify-content: space-between;

  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);

  font-size: 14px;
  font-weight: 600;
}

.notification__empty {
  padding: 32px 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.notification__item {
  cursor: pointer;
  padding: 10px 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.notification__item:last-child {
  border-bottom: none;
}

.notification__item:hover {
  background: var(--el-fill-color-light);
}

.notification__title {
  overflow: hidden;
  display: flex;
  gap: 6px;
  align-items: center;

  font-size: 13px;
  color: var(--el-text-color-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.notification__item--read .notification__title {
  color: var(--el-text-color-secondary);
}

.notification__dot {
  flex: none;

  width: 6px;
  height: 6px;
  border-radius: 50%;

  background: var(--el-color-primary);
}

.notification__meta {
  display: flex;
  gap: 8px;
  align-items: center;

  margin-top: 6px;

  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.notification__footer {
  padding-top: 8px;
  border-top: 1px solid var(--el-border-color-lighter);
  text-align: center;
}

.notification__preview-meta {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 16px;
}

.notification__preview-time {
  margin-left: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.notification__preview-content {
  overflow: auto;

  min-height: 120px;
  max-height: 400px;
  padding: 16px;
  border-radius: 6px;

  font-size: 14px;
  line-height: 1.8;
  overflow-wrap: break-word;

  background: var(--el-fill-color-lighter);
}

.notification__preview-content :deep(img) {
  max-width: 100%;
}

.notification__preview-content :deep(p) {
  margin: 0 0 8px;
}

.notification__preview-remark {
  margin-top: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
