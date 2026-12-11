<script setup lang="ts">
/**
 * 存储文件管理页：分页查看上传文件，支持预览、下载、删除与分片上传。
 * 私密文件通过后端下发的短期签名地址访问，上传默认使用私密可见性。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { Icon } from '@iconify/vue'
import { ElMessage, ElMessageBox, ElNotification, ElTag } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref, unref } from 'vue'
import { PermissionEnum, StorageBizEnum, StorageVisibilityEnum } from '~shared/enums'
import { FilePreview } from '~web/components'
import { hasPermission } from '~web/directives'
import { useChunkUpload, usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'

const pageInstance = usePageInstance()
const previewInstance = ref<InstanceType<typeof FilePreview>>()
const selectedIds = ref<string[]>([])
const fileInputRef = ref<HTMLInputElement>()
const chunkDialogVisible = ref(false)
const { uploading, percent, fileName, uploadedBytes, totalBytes, upload, abort } = useChunkUpload()

const bizLabelMap = new Map(StorageBizEnum.items.map(item => [item.value, item.label]))
const visibilityLabelMap = new Map(StorageVisibilityEnum.items.map(item => [item.value, item.label]))

/** 文件扩展名到类型图标的映射，图标由 Iconify 按需从 CDN 拉取并缓存 */
const FILE_ICON_MAP = new Map<string, string>([
  ['pdf', 'vscode-icons:file-type-pdf2'],
  ['doc', 'vscode-icons:file-type-word'],
  ['docx', 'vscode-icons:file-type-word'],
  ['rtf', 'vscode-icons:file-type-word'],
  ['odt', 'vscode-icons:file-type-word'],
  ['xls', 'vscode-icons:file-type-excel'],
  ['xlsx', 'vscode-icons:file-type-excel'],
  ['csv', 'vscode-icons:file-type-excel'],
  ['ppt', 'vscode-icons:file-type-powerpoint'],
  ['pptx', 'vscode-icons:file-type-powerpoint'],
  ['zip', 'vscode-icons:file-type-zip2'],
  ['7z', 'vscode-icons:file-type-zip2'],
  ['rar', 'vscode-icons:file-type-zip2'],
  ['gz', 'vscode-icons:file-type-zip2'],
  ['tar', 'vscode-icons:file-type-zip2'],
  ['md', 'vscode-icons:file-type-markdown'],
  ['png', 'vscode-icons:file-type-image'],
  ['jpg', 'vscode-icons:file-type-image'],
  ['jpeg', 'vscode-icons:file-type-image'],
  ['gif', 'vscode-icons:file-type-image'],
  ['webp', 'vscode-icons:file-type-image'],
  ['bmp', 'vscode-icons:file-type-image'],
  ['svg', 'vscode-icons:file-type-image'],
  ['avif', 'vscode-icons:file-type-image'],
  ['heic', 'vscode-icons:file-type-image'],
  ['mp4', 'vscode-icons:file-type-video'],
  ['webm', 'vscode-icons:file-type-video'],
  ['mov', 'vscode-icons:file-type-video'],
  ['mp3', 'vscode-icons:file-type-audio'],
  ['wav', 'vscode-icons:file-type-audio'],
  ['flac', 'vscode-icons:file-type-audio'],
  ['m4a', 'vscode-icons:file-type-audio'],
])

/** 按扩展名推断文件类型图标，未命中时回退 MIME 大类，最终用通用文件图标 */
function resolveFileIcon(row: { originalName?: string, contentType?: string }) {
  const extension = row.originalName?.split('.').pop()?.toLowerCase() ?? ''
  const icon = FILE_ICON_MAP.get(extension)

  if (icon) {
    return icon
  }

  const contentType = row.contentType ?? ''

  if (contentType.startsWith('image/')) {
    return 'vscode-icons:file-type-image'
  }

  if (contentType.startsWith('video/')) {
    return 'vscode-icons:file-type-video'
  }

  if (contentType.startsWith('audio/')) {
    return 'vscode-icons:file-type-audio'
  }

  return 'vscode-icons:default-file'
}

/** 以 1024 为进制逐级换算到 B/KB/MB/GB，非字节单位保留一位小数 */
function formatSize(size: number) {
  const units = ['B', 'KB', 'MB', 'GB']
  let value = size
  let index = 0

  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index++
  }

  const display = index === 0
    ? value
    : value.toFixed(1)

  return `${display} ${units[index]}`
}

const columns = computed<PlusColumn[]>(() => [
  {
    label: '文件名',
    prop: 'originalName',
    minWidth: 200,
    tableColumnProps: {
      align: 'center',
      className: 'storage-name-cell',
      showOverflowTooltip: true,
    },
  },
  {
    label: '业务类型',
    prop: 'biz',
    minWidth: 100,
    valueType: 'select',
    options: StorageBizEnum.items,
    render(value) {
      return h(ElTag, { type: 'info' }, {
        default: () => bizLabelMap.get(value) ?? value,
      })
    },
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '可见性',
    prop: 'visibility',
    minWidth: 100,
    valueType: 'select',
    options: StorageVisibilityEnum.items,
    render(value) {
      return h(ElTag, {
        type: value === StorageVisibilityEnum.PUBLIC
          ? 'success'
          : 'info',
      }, {
        default: () => visibilityLabelMap.get(value) ?? value,
      })
    },
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '文件类型',
    prop: 'contentType',
    minWidth: 160,
    valueType: 'text',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '大小',
    prop: 'size',
    minWidth: 100,
    render(value) {
      return formatSize(Number(value))
    },
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '上传者',
    prop: 'ownerName',
    minWidth: 120,
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '创建时间',
    prop: 'createdAt',
    width: 200,
    valueType: 'date-picker',
    fieldProps: {
      type: 'datetimerange',
    },
    tableColumnProps: {
      align: 'center',
    },
  },
])

const pageProps = computed<PlusPageProps>(() => {
  return {
    columns: unref(columns),
    search: {
      showNumber: 3,
    },
    defaultPageInfo: {
      page: 1,
      pageSize: 20,
    },
    table: {
      adaptive: true,
      hasIndexColumn: true,
      isSelection: true,
      indexTableColumnProps: {
        label: '序号',
      },
      actionBar: {
        actionBarTableColumnProps: {
          align: 'center',
        },
        buttons: [
          {
            text: '预览',
            code: 'preview',
            props: () => ({
              type: 'primary',
            }),
            onClick({ row }) {
              previewFile(row.id, row.originalName)
            },
          },
          {
            text: '下载',
            code: 'download',
            props: () => ({
              type: 'success',
            }),
            onClick({ row }) {
              downloadFile(row.id)
            },
          },
          {
            text: '删除',
            code: 'delete',
            show: hasPermission(PermissionEnum.SYSTEM_STORAGE_REMOVE),
            props: () => ({
              type: 'warning',
            }),
            confirm: {
              message: ({ row }) => `确定删除文件【${row.originalName}】吗？删除后不可恢复。`,
              options: {
                type: 'warning',
              },
            },
            onConfirm({ row }) {
              remove([row.id])
            },
          },
        ],
      },
      onSelectionChange: (data: any[]) => {
        selectedIds.value = Array.from(data, item => item.id)
      },
    },
    request: async (params) => {
      const _params = cloneDeep(params)

      // 日期区间转换为后端约定的 beginTime/endTime
      if (_params.createdAt) {
        Reflect.set(_params, 'beginTime', _params.createdAt[0])
        Reflect.set(_params, 'endTime', _params.createdAt[1])
      }

      Reflect.deleteProperty(_params, 'createdAt')

      return await Apis.Storage.findPage({
        data: toPayload(_params),
      })
    },
    searchCardProps: {
      shadow: 'never',
    },
    tableCardProps: {
      shadow: 'never',
    },
  }
})

/** 预览文件：向后端换取可访问地址后在弹窗内直接渲染，不再跳转新标签页 */
async function previewFile(id: string, name: string) {
  const { url } = await Apis.Storage.getFileUrl({
    pathParams: { id },
    params: { download: 'false' },
  })

  previewInstance.value?.open({ url, name })
}

/** 下载文件：后端返回附件响应，交给浏览器直接落盘 */
async function downloadFile(id: string) {
  const { url } = await Apis.Storage.getFileUrl({
    pathParams: { id },
    params: { download: 'true' },
  })
  const link = document.createElement('a')

  link.href = url
  link.rel = 'noopener'
  link.click()
}

function remove(ids: string[]) {
  Apis.Storage.remove({
    data: { ids },
  }).then(() => {
    ElNotification.success({
      title: '通知',
      message: '删除成功',
    })
    pageInstance.value.getList()
  })
}

function confirmRemove() {
  if (!selectedIds.value.length) {
    ElMessage.warning('请选择要删除的文件')
    return
  }

  ElMessageBox.confirm('确定删除选中的文件吗？删除后不可恢复。', {
    type: 'warning',
    title: '提示',
  })
    .then(() => {
      remove([...selectedIds.value])
    })
    .catch(() => {})
}

function pickFile() {
  fileInputRef.value?.click()
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  // 立即清空 input，保证取消后重新选择同一文件仍能触发 change
  input.value = ''

  if (!file) {
    return
  }

  chunkDialogVisible.value = true

  // 上传前先弹进度框，分片失败后可关闭弹窗重新选择同一文件续传
  try {
    await upload(file, {
      visibility: StorageVisibilityEnum.PRIVATE,
      biz: StorageBizEnum.ATTACHMENT,
    })
    chunkDialogVisible.value = false
    ElNotification.success({
      title: '通知',
      message: `上传成功：${file.name}`,
    })
    pageInstance.value.getList()
  }
  catch (error) {
    // 直传存储服务的错误不经过请求拦截器，这里统一提示；关闭弹窗后可重新选择同一文件从断点续传
    chunkDialogVisible.value = false
    ElMessage.error(error instanceof Error
      ? error.message
      : '上传失败')
  }
}

async function cancelUpload() {
  await abort()
  chunkDialogVisible.value = false
  ElMessage.info('已取消上传')
}
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-button type="primary" @click="pickFile">
            <template #icon>
              <Icon icon="ep:upload" />
            </template>
            {{ '上传文件' }}
          </el-button>
          <el-button v-permission="PermissionEnum.SYSTEM_STORAGE_REMOVE" type="danger" @click="confirmRemove">
            <template #icon>
              <Icon icon="ep:delete" />
            </template>
            {{ '批量删除' }}
          </el-button>
        </el-space>
      </template>

      <template #plus-cell-originalName="{ row }">
        <div class="storage-name">
          <span class="storage-name__text" :title="row.originalName">{{ row.originalName }}</span>
          <span class="storage-name__badge">
            <Icon class="storage-name__icon" :icon="resolveFileIcon(row)" />
          </span>
        </div>
      </template>
    </plus-page>

    <input
      ref="fileInputRef"
      type="file"
      class="chunk-upload__input"
      accept=".jpg,.jpeg,.png,.gif,.webp,.avif,.heic,.pdf,.zip,.docx,.xlsx"
      @change="handleFileChange"
    >

    <FilePreview ref="previewInstance" />

    <el-dialog
      v-model="chunkDialogVisible"
      title="上传文件"
      width="480px"
      :close-on-click-modal="false"
      :close-on-press-escape="false"
      :show-close="false"
    >
      <div class="chunk-upload">
        <div class="chunk-upload__name">
          {{ fileName }}
        </div>
        <el-progress :percentage="percent" :stroke-width="12" />
        <div class="chunk-upload__size">
          {{ formatSize(uploadedBytes) }} / {{ formatSize(totalBytes) }}
        </div>
      </div>
      <template #footer>
        <el-button :disabled="!uploading" @click="cancelUpload">
          取消上传
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
/* 文件名单元格：图标以三角形角标的形式贴在单元格右上角 */
:deep(.storage-name-cell) {
  position: relative;
  overflow: hidden;
}

.storage-name {
  box-sizing: border-box;
  width: 100%;
  padding-right: 24px;
}

.storage-name__text {
  overflow: hidden;
  display: block;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.storage-name__badge {
  position: absolute;
  top: 0;
  right: 0;

  display: flex;
  justify-content: flex-end;

  width: 32px;
  height: 32px;
  padding: 3px;

  background: var(--el-color-primary-light-9);
  clip-path: polygon(0 0, 100% 0, 100% 100%);
}

.storage-name__icon {
  font-size: 14px;
}

.chunk-upload__input {
  display: none;
}

.chunk-upload__name {
  overflow: hidden;

  margin-bottom: 12px;

  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chunk-upload__size {
  margin-top: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: right;
}
</style>
