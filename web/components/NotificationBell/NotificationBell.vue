<script setup lang="ts">
import type { CurrentUserFindNoticesResDto } from '~web/apis/globals'
import { Icon } from '@iconify/vue'
import dayjs from 'dayjs'
import { onMounted, ref } from 'vue'
import { NoticeTypeEnum } from '~shared/enums'
import { useNoticeStream } from '~web/hooks'
import { sanitizeHtml } from '~web/utils'

defineOptions({
  name: 'NotificationBell',
})

type NoticeItem = CurrentUserFindNoticesResDto['data'][number]

const typeLabelMap = new Map(NoticeTypeEnum.items.map(item => [item.value, item.label]))

const loading = ref(false)
const total = ref(0)
const notices = ref<NoticeItem[]>([])
const popoverVisible = ref(false)
const previewVisible = ref(false)
const current = ref<NoticeItem>()

async function load() {
  try {
    loading.value = true

    const res = await Apis.CurrentUser.findNotices()

    notices.value = res.data
    total.value = res.total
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

function showPreview(item: NoticeItem) {
  current.value = item
  popoverVisible.value = false
  previewVisible.value = true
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
        :value="total"
        :max="99"
        :hidden="total === 0"
        class="notification-bell"
      >
        <el-button text circle aria-label="通知公告">
          <Icon icon="ep:bell" />
        </el-button>
      </el-badge>
    </template>

    <div class="notification">
      <div class="notification__header">
        通知公告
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
          @click="showPreview(item)"
        >
          <div class="notification__title">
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
  display: inline-flex;
}

.notification-bell :deep(.el-badge__content) {
  top: 6px;
  right: 10px;
}

.notification__header {
  padding-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.notification__empty {
  padding: 32px 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.notification__item {
  padding: 10px 8px;
  cursor: pointer;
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
  font-size: 13px;
  color: var(--el-text-color-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.notification__meta {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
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
  min-height: 120px;
  max-height: 400px;
  padding: 16px;
  overflow: auto;
  font-size: 14px;
  line-height: 1.8;
  word-break: break-word;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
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
