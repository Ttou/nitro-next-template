<script setup lang="ts">
/**
 * 登录页：账号密码登录，按服务端开关动态启用验证码与注册入口。
 * 同时提供找回密码、重发激活邮件的辅助弹窗。
 */
import type { FormInstance } from 'element-plus'
import type { PlusColumn } from 'plus-pro-components'

import type { LoginReqDto } from '~web/apis/globals'
import { Icon } from '@iconify/vue'
import { ElMessage } from 'element-plus'
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { forgotPasswordReqSchema, loginReqSchema, resendVerificationReqSchema } from '~shared/dtos'
import { ImageCaptcha } from '~web/components'
import { useUserStore } from '~web/store'
import { zodFormRules } from '~web/utils'

defineOptions({
  name: 'LoginView',
})

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const loading = ref(false)
const captchaEnabled = ref(true)
const registerEnabled = ref(false)
const formRef = useTemplateRef('formRef')
const formModel = ref<LoginReqDto>({
  userName: '',
  password: '',
  captchaId: '',
  captchaValue: '',
})

// 登录选项与注册开关由服务端下发，任一接口失败都不影响另一种登录方式
onMounted(async () => {
  try {
    const options = await Apis.Auth.getLoginOptions()

    captchaEnabled.value = options.captchaEnabled
  }
  catch {}

  try {
    const options = await Apis.Auth.getRegisterOptions()

    registerEnabled.value = options.enabled
  }
  catch {}
})

/**
 * 登录表单校验
 *
 * 直接复用服务端 `loginReqSchema`（已含 trim），保证两端规则一致；
 * 验证码开启时额外要求填写，关闭时不渲染且不校验
 */
const formRules = computed(() => zodFormRules(loginReqSchema(), {
  extra: captchaEnabled.value
    ? {
        captchaId: {
          required: true,
          message: '验证码加载失败，请点击图片刷新',
          trigger: ['blur', 'change'],
        },
        captchaValue: {
          required: true,
          message: '请输入验证码',
          trigger: ['blur', 'change'],
        },
      }
    : {},
}))

const formColumns = computed<PlusColumn[]>(() => [
  {
    label: '账号',
    hasLabel: false,
    prop: 'userName',
    fieldProps: {
      placeholder: '请输入账号',
    },
  },
  {
    label: '密码',
    hasLabel: false,
    prop: 'password',
    fieldProps: {
      placeholder: '请输入密码',
      type: 'password',
      showPassword: true,
    },
  },
  ...(captchaEnabled.value
    ? [
        {
          label: '验证码',
          hasLabel: false,
          prop: 'captchaValue',
        },
      ]
    : []),
])

// 找回密码
const forgotVisible = ref(false)
const forgotLoading = ref(false)
const forgotFormRef = ref<FormInstance>()
const forgotForm = ref({ email: '' })
const forgotRules = zodFormRules(forgotPasswordReqSchema())

/** 打开找回密码弹窗并清空邮箱，防止残留上次输入 */
function showForgot() {
  forgotForm.value = { email: '' }
  forgotVisible.value = true
}

/** 校验邮箱后请求发送重置密码邮件，结果提示文案以后端返回为准 */
async function confirmForgot() {
  const valid = await forgotFormRef.value?.validate().catch(() => false)

  if (!valid) {
    return
  }

  try {
    forgotLoading.value = true

    const result = await Apis.Auth.forgotPassword({
      data: forgotForm.value,
    })

    forgotVisible.value = false

    ElMessage.success(result.message)
  }
  catch {}
  finally {
    forgotLoading.value = false
  }
}

// 重发激活邮件
const resendVisible = ref(false)
const resendLoading = ref(false)
const resendFormRef = ref<FormInstance>()
const resendForm = ref({ email: '' })
const resendRules = zodFormRules(resendVerificationReqSchema())

/** 打开重发激活邮件弹窗并清空邮箱 */
function showResend() {
  resendForm.value = { email: '' }
  resendVisible.value = true
}

/** 校验邮箱后重新发送激活邮件 */
async function confirmResend() {
  const valid = await resendFormRef.value?.validate().catch(() => false)

  if (!valid) {
    return
  }

  try {
    resendLoading.value = true

    const result = await Apis.Auth.resendVerification({
      data: resendForm.value,
    })

    resendVisible.value = false

    ElMessage.success(result.message)
  }
  catch {}
  finally {
    resendLoading.value = false
  }
}

/** 只接受站内路径，避免被构造成外部跳转 */
function resolveRedirect(value: unknown) {
  return typeof value === 'string'
    && value.startsWith('/')
    && !value.startsWith('//')
    && value !== '/login'
    ? value
    : '/'
}

/** 登录成功后跳回 redirect 指定的站内地址，失败时保留页面供用户重试 */
async function handleLogin() {
  loading.value = true

  try {
    await userStore.login(formModel.value)

    loading.value = false

    router.replace(resolveRedirect(route.query.redirect))
  }
  catch {
    loading.value = false
  }
}

async function handleEnter() {
  const valid = await formRef.value?.handleSubmit()

  if (valid) {
    handleLogin()
  }
}
</script>

<template>
  <div class="view">
    <div class="form">
      <div class="form-header">
        <Icon icon="ep:monitor" />
      </div>
      <plus-form
        ref="formRef"
        v-model="formModel"
        :columns="formColumns"
        :rules="formRules"
        size="large"
        @submit="handleLogin"
      >
        <template v-if="captchaEnabled" #plus-field-captchaValue>
          <ImageCaptcha
            v-model:captcha-id="formModel.captchaId"
            v-model:captcha-value="formModel.captchaValue"
            @enter="handleEnter"
          />
        </template>
        <template #footer="{ handleSubmit }">
          <div class="form-footer">
            <el-button class="login-btn" type="primary" :loading="loading" @click="handleSubmit">
              {{ '登录' }}
            </el-button>
            <div class="form-links">
              <div class="form-links__left">
                <el-link v-if="registerEnabled" type="primary" :underline="false" @click="router.push('/register')">
                  注册账号
                </el-link>
                <el-link v-if="registerEnabled" type="primary" :underline="false" @click="showResend">
                  重发激活邮件
                </el-link>
              </div>
              <el-link type="primary" :underline="false" @click="showForgot">
                忘记密码？
              </el-link>
            </div>
          </div>
        </template>
      </plus-form>
    </div>

    <el-dialog v-model="forgotVisible" title="找回密码" width="420px" append-to-body>
      <el-form ref="forgotFormRef" :model="forgotForm" :rules="forgotRules" label-width="80px">
        <el-form-item label="注册邮箱" prop="email">
          <el-input v-model="forgotForm.email" placeholder="请输入注册邮箱" @keyup.enter="confirmForgot" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="forgotVisible = false">
          取消
        </el-button>
        <el-button type="primary" :loading="forgotLoading" @click="confirmForgot">
          发送重置邮件
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="resendVisible" title="重发激活邮件" width="420px" append-to-body>
      <el-form ref="resendFormRef" :model="resendForm" :rules="resendRules" label-width="80px">
        <el-form-item label="注册邮箱" prop="email">
          <el-input v-model="resendForm.email" placeholder="请输入注册邮箱" @keyup.enter="confirmResend" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="resendVisible = false">
          取消
        </el-button>
        <el-button type="primary" :loading="resendLoading" @click="confirmResend">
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

  .form {
    width: 400px;
    min-height: 300px;

    .form-header {
      font-size: 84px;
      color: var(--el-color-primary);
      text-align: center;
    }

    .form-footer {
      width: 100%;
    }

    .login-btn {
      width: 100%;
    }

    .form-links {
      display: flex;
      justify-content: space-between;
      margin-top: 12px;

      .form-links__left {
        display: flex;
        gap: 16px;
      }
    }
  }
}
</style>
