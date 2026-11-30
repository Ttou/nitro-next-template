<script setup lang="ts">
import { ref } from 'vue'
import { Cropper } from 'vue-advanced-cropper'
import 'vue-advanced-cropper/dist/style.css'

defineOptions({
  name: 'AvatarCropper',
})

const emit = defineEmits<{
  cropped: [file: File]
}>()

interface CropperInstance {
  getResult: () => { canvas: HTMLCanvasElement | null }
}

const visible = ref(false)
const imageSrc = ref('')
const processing = ref(false)
const cropperRef = ref<CropperInstance>()

function release() {
  if (imageSrc.value) {
    URL.revokeObjectURL(imageSrc.value)
    imageSrc.value = ''
  }
}

function open(file: File) {
  release()
  imageSrc.value = URL.createObjectURL(file)
  visible.value = true
}

function close() {
  visible.value = false
  release()
}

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
  height: 360px;
  overflow: hidden;
  background: var(--el-fill-color-lighter);
  border-radius: 8px;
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
