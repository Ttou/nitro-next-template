<script setup lang="ts">
/**
 * 头像裁剪弹窗
 *
 * 通过 `open(file)` 打开并展示 1:1 裁剪框，确认后输出 WebP 文件；
 * 预览地址基于 objectURL，关闭或重新打开时会释放，避免内存泄漏。
 */
import { ref } from 'vue'
import { Cropper } from 'vue-advanced-cropper'
import 'vue-advanced-cropper/dist/style.css'

defineOptions({
  name: 'AvatarCropper',
})

const emit = defineEmits<{
  /** 裁剪完成，返回可直接上传的头像文件 */
  cropped: [file: File]
}>()

interface ICropperInstance {
  getResult: () => { canvas: HTMLCanvasElement | null }
}

const visible = ref(false)
const imageSrc = ref('')
const processing = ref(false)
const cropperRef = ref<ICropperInstance>()

function release() {
  if (imageSrc.value) {
    URL.revokeObjectURL(imageSrc.value)
    imageSrc.value = ''
  }
}

/** 用新文件打开裁剪框，会先释放上一张图片的 objectURL */
function open(file: File) {
  release()
  imageSrc.value = URL.createObjectURL(file)
  visible.value = true
}

function close() {
  visible.value = false
  release()
}

/** 导出裁剪结果；canvas 转 blob 失败时静默关闭，不产出半成品文件 */
async function confirm() {
  const canvas = cropperRef.value?.getResult().canvas

  if (!canvas) {
    close()
    return
  }

  processing.value = true

  try {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.9))

    if (blob) {
      emit('cropped', new File([blob], 'avatar.webp', { type: 'image/webp' }))
      close()
    }
  }
  finally {
    processing.value = false
  }
}

defineExpose({ open })
</script>

<template>
  <el-dialog
    v-model="visible"
    title="裁剪头像"
    width="480px"
    append-to-body
    :close-on-click-modal="false"
    @closed="release"
  >
    <div class="avatar-cropper">
      <Cropper
        ref="cropperRef"
        :src="imageSrc"
        :stencil-props="{ aspectRatio: 1 }"
        :canvas="{ width: 512, height: 512 }"
        class="avatar-cropper__cropper"
      />
    </div>
    <div class="avatar-cropper__tip">
      拖动图片调整位置，拖动裁剪框边缘调整大小
    </div>
    <template #footer>
      <el-button @click="close">
        取消
      </el-button>
      <el-button type="primary" :loading="processing" @click="confirm">
        确定
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.avatar-cropper {
  overflow: hidden;
  height: 360px;
  border-radius: 8px;
  background: var(--el-fill-color-lighter);
}

.avatar-cropper :deep(.vue-advanced-cropper) {
  height: 100%;
}

.avatar-cropper__tip {
  margin-top: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: center;
}
</style>
