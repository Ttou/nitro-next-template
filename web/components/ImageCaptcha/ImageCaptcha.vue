<script setup lang="ts">
/**
 * 图片验证码
 *
 * 挂载时自动拉取一张验证码，点击图片可刷新；输入值与 captchaId 通过 v-model 双向同步，
 * 回车时抛出 `enter`，便于登录表单直接提交。
 */
import { ref } from 'vue'
import { string } from 'vue-types'

defineOptions({
  name: 'ImageCaptcha',
})

defineProps({
  /** 用户输入的验证码文本（v-model:captchaValue） */
  captchaValue: string().def(''),
  /** 本次验证码对应的服务端标识（v-model:captchaId） */
  captchaId: string().def(''),
})

/**
 * 事件：`update:captchaValue` 输出输入内容，`update:captchaId` 在刷新后同步新标识，
 * `enter` 表示输入框回车（便于登录表单直接提交）
 */
const emit = defineEmits(['update:captchaValue', 'update:captchaId', 'enter'])

const imgSrc = ref('')

function handleInput(val: string) {
  emit('update:captchaValue', val)
}

/** 向服务端换一张验证码，并同步新的 captchaId */
async function refresh() {
  const data = await Apis.Captcha.image()

  imgSrc.value = data.captchaImage

  emit('update:captchaId', data.captchaId)
}

function handleEnter() {
  emit('enter')
}

refresh()
</script>

<template>
  <div class="image-captcha">
    <el-input
      :model-value="captchaValue"
      placeholder="请输入验证码"
      @input="handleInput"
      @keyup.enter="handleEnter"
    />
    <img :src="imgSrc" alt="验证码" style="cursor: pointer;" @click="refresh">
  </div>
</template>

<style scoped>
.image-captcha {
  display: flex;
  gap: 10px;
  width: 100%;
}
</style>
