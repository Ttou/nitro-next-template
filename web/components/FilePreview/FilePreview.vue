<script setup lang="ts">
/**
 * 文件预览弹窗
 *
 * 基于 @file-viewer/vue3 在浏览器内直接渲染 PDF / Office / 文本 / 图片 / 音视频，不依赖服务端转码；
 * 通过 `open({ url, name })` 打开，关闭时销毁预览实例，及时释放解析 Worker 与渲染资源。
 */
import type { FileViewerExpose, FileViewerOptions } from '@file-viewer/vue3'
import litePreset from '@file-viewer/preset-lite'
import officePreset from '@file-viewer/preset-office'
import { FileViewer } from '@file-viewer/vue3'
import { ElMessage } from 'element-plus'
import { computed, ref } from 'vue'
import { useSettingStore } from '~web/store'
import '@file-viewer/vue3/dist/file-viewer3.css'

defineOptions({
  name: 'FilePreview',
})

/** 打开预览所需的文件信息，url 为后端下发的公开地址或短期签名地址 */
export interface PreviewTarget {
  url: string
  name: string
}

const settingStore = useSettingStore()

const visible = ref(false)
const target = ref<PreviewTarget>()
const viewerRef = ref<FileViewerExpose>()

/** 渲染器装配：办公文档（PDF / Word / Excel / PPT / OFD）与轻量（文本 / 代码 / 图片 / 音视频）两条链路 */
const viewerOptions = computed<FileViewerOptions>(() => ({
  preset: [officePreset, litePreset],
  rendererMode: 'replace',
  theme: settingStore.isDark
    ? 'dark'
    : 'light',
}))

const title = computed(() => target.value?.name ?? '文件预览')

/** 用文件信息打开预览弹窗 */
function open(file: PreviewTarget) {
  target.value = file
  visible.value = true
}

/** 预览器内部报错时关闭弹窗并提示，避免停留在空白渲染面 */
function handleError(message: string) {
  ElMessage.error(message || '文件预览失败')
  visible.value = false
}

defineExpose({ open })
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="title"
    width="min(1200px, 92vw)"
    top="5vh"
    destroy-on-close
    append-to-body
  >
    <div class="file-preview">
      <FileViewer
        v-if="target"
        ref="viewerRef"
        :url="target.url"
        :name="target.name"
        :options="viewerOptions"
        @error="handleError"
      />
    </div>
  </el-dialog>
</template>

<style scoped>
.file-preview {
  height: 75vh;
}
</style>
