<script setup lang="ts">
/**
 * 账号激活页：读取 URL 中的 token 调用激活接口，并展示加载/成功/失败三态。
 * 激活失败时允许用户重新发送激活邮件。
 */
import type { FormInstance } from 'element-plus'
import { Icon } from '@iconify/vue'
import { ElMessage } from 'element-plus'
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ResendVerificationReqDto } from '~shared/dtos'
import { validatorFormRules } from '~web/utils'

defineOptions({
  name: 'ActivateView',
})

const route = useRoute()
const router = useRouter()

/** 激活令牌来自激活邮件中的链接参数，缺失时无法发起激活 */
const token = computed(() => typeof route.query.token === 'string'
  ? route.query.token
  : '')
const status = ref<'loading' | 'success' | 'error'>('loading')
const message = ref('')

const resendVisible = ref(false)
const resending = ref(false)
const resendFormRef = ref<FormInstance>()
const resendForm = ref({ email: '' })
const resendRules = validatorFormRules(ResendVerificationReqDto)

// 进入页面即校验 token 并调用激活接口，结果统一落到 status/message
onMounted(async () => {
  if (!token.value) {
    status.value = 'error'
    message.value = '激活链接缺少令牌，请重新获取激活邮件'
    return
  }

  try {
    const result = await Apis.Auth.verifyEmail({
      data: {
        token: token.value,
      },
    })

    status.value = 'success'
    message.value = result.message
  }
  catch (error) {
    status.value = 'error'
    message.value = error instanceof Error
      ? error.message
      : '激活失败，请重新获取激活邮件'
  }
})

/** 打开重发激活邮件弹窗并清空邮箱 */
function showResend() {
  resendForm.value = { email: '' }
  resendVisible.value = true
}

/** 校验邮箱后重新发送激活邮件 */
async function handleResend() {
  const valid = await resendFormRef.value?.validate().catch(() => false)

  if (!valid) {
    return
  }

  try {
    resending.value = true

    const result = await Apis.Auth.resendVerification({
      data: resendForm.value,
    })

    resendVisible.value = false

    ElMessage.success(result.message)
  }
  catch {}
  finally {
    resending.value = false
  }
}
</script>

<template>
  <div class="view">
    <div class="card">
      <div class="card-icon" :class="`card-icon--${status}`">
        <Icon
          :icon="status === 'loading'
            ? 'ep:loading'
            : status === 'success'
              ? 'ep:circle-check'
              : 'ep:circle-close'"
        />
      </div>

      <template v-if="status === 'loading'">
        <div class="card-title">
          正在激活账号
        </div>
        <p class="card-message">
          请稍候，正在验证激活链接…
        </p>
      </template>

      <template v-else-if="status === 'success'">
        <div class="card-title">
          激活成功
        </div>
        <p class="card-message">
          {{ message }}
        </p>
        <el-button type="primary" @click="router.replace('/login')">
          去登录
        </el-button>
      </template>

      <template v-else>
        <div class="card-title">
          激活失败
        </div>
        <p class="card-message">
          {{ message }}
        </p>
        <div class="card-actions">
          <el-button @click="router.replace('/login')">
            返回登录
          </el-button>
          <el-button type="primary" @click="showResend">
            重新发送激活邮件
          </el-button>
        </div>
      </template>
    </div>

    <el-dialog v-model="resendVisible" title="重新发送激活邮件" width="420px" append-to-body>
      <el-form ref="resendFormRef" :model="resendForm" :rules="resendRules" label-width="80px">
        <el-form-item label="注册邮箱" prop="email">
          <el-input v-model="resendForm.email" placeholder="请输入注册邮箱" @keyup.enter="handleResend" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="resendVisible = false">
          取消
        </el-button>
        <el-button type="primary" :loading="resending" @click="handleResend">
          发送
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.view {
  display: flex;
  align-items: center;
  justify-content: center;

  width: 100%;
  height: 100%;

  background: var(--el-bg-color-page);

  .card {
    width: 440px;
    padding: 40px 32px;
    border-radius: 8px;

    text-align: center;

    background: var(--el-bg-color);

    .card-icon {
      font-size: 56px;

      &--success {
        color: var(--el-color-success);
      }

      &--error {
        color: var(--el-color-danger);
      }

      &--loading {
        color: var(--el-color-primary);
        animation: rotating 1.5s linear infinite;
      }
    }

    .card-title {
      margin: 16px 0 8px;
      font-size: 20px;
      font-weight: 600;
    }

    .card-message {
      margin: 0 0 24px;
      color: var(--el-text-color-secondary);
    }

    .card-actions {
      display: flex;
      gap: 12px;
      justify-content: center;
    }
  }
}

@keyframes rotating {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}
</style>
