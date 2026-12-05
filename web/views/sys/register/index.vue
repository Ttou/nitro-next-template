<script setup lang="ts">
/**
 * 自助注册页：账号注册后提示激活邮箱，并支持重新发送激活邮件。
 * 注册开关关闭时直接展示提示，不允许提交。
 */
import type { FormInstance, FormRules } from 'element-plus'
import { Icon } from '@iconify/vue'
import { ElMessage } from 'element-plus'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { registerReqSchema } from '~shared/dtos'
import { passwordText } from '~shared/dtos/zod'
import { ImageCaptcha } from '~web/components'
import { encryptPassword, zodFormRules } from '~web/utils'

defineOptions({
  name: 'RegisterView',
})

const router = useRouter()

const enabled = ref<boolean | null>(null)
const captchaEnabled = ref(false)
const loading = ref(false)
const resending = ref(false)
const submitted = ref(false)
const submittedEmail = ref('')
const formRef = ref<FormInstance>()
const form = ref({
  userName: '',
  nickName: '',
  email: '',
  password: '',
  confirmPassword: '',
  captchaId: '',
  captchaValue: '',
})
// 在服务端 schema 基础上补充「两次密码一致」的前端校验；验证码开启时额外要求填写
const rules = computed<FormRules>(() => ({
  ...zodFormRules(registerReqSchema()),
  confirmPassword: [
    {
      trigger: ['blur', 'change'],
      validator: (_rule, value, callback) => {
        if (!value) {
          callback(new Error('确认密码不能为空'))
          return
        }

        if (value !== form.value.password) {
          callback(new Error('两次输入的密码不一致'))
          return
        }

        callback()
      },
    },
  ],
  ...(captchaEnabled.value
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
    : {}),
}))

// 查询注册开关；失败时按关闭处理，避免暴露注册表单
onMounted(async () => {
  try {
    const result = await Apis.Auth.getRegisterOptions()

    enabled.value = result.enabled
    captchaEnabled.value = result.captchaEnabled
  }
  catch {
    enabled.value = false
  }
})

/** 校验表单与密码强度后，加密密码提交注册 */
async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)

  if (!valid) {
    return
  }

  const passwordCheck = passwordText().safeParse(form.value.password)

  if (!passwordCheck.success) {
    ElMessage.error(passwordCheck.error.issues[0]?.message ?? '密码格式不正确')
    return
  }

  try {
    loading.value = true

    const result = await Apis.Auth.register({
      data: {
        userName: form.value.userName,
        nickName: form.value.nickName,
        email: form.value.email,
        password: await encryptPassword(form.value.password),
        captchaId: form.value.captchaId,
        captchaValue: form.value.captchaValue,
      },
    })

    submittedEmail.value = form.value.email
    submitted.value = true

    ElMessage.success(result.message)
  }
  catch {}
  finally {
    loading.value = false
  }
}

/** 向刚注册的邮箱重发激活邮件 */
async function handleResend() {
  try {
    resending.value = true

    const result = await Apis.Auth.resendVerification({
      data: {
        email: submittedEmail.value,
      },
    })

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
    <div class="form">
      <div class="form-header">
        <Icon icon="ep:user" />
      </div>

      <template v-if="enabled === false">
        <div class="form-title">
          注册功能未开启
        </div>
        <el-alert
          title="管理员尚未开启自助注册，请联系管理员创建账号。"
          type="warning"
          :closable="false"
          show-icon
        />
        <el-button class="submit-btn" type="primary" @click="router.replace('/login')">
          返回登录
        </el-button>
      </template>

      <template v-else-if="submitted">
        <div class="form-title">
          注册成功
        </div>
        <el-result icon="success" title="请激活账号">
          <template #sub-title>
            <p>激活邮件已发送至 {{ submittedEmail }}</p>
            <p>请在 24 小时内点击邮件中的链接完成激活。</p>
          </template>
        </el-result>
        <div class="result-actions">
          <el-button :loading="resending" @click="handleResend">
            重新发送激活邮件
          </el-button>
          <el-button type="primary" @click="router.replace('/login')">
            返回登录
          </el-button>
        </div>
      </template>

      <template v-else>
        <div class="form-title">
          注册账号
        </div>
        <el-form ref="formRef" :model="form" :rules="rules" label-position="top" size="large">
          <el-form-item label="账号" prop="userName">
            <el-input v-model="form.userName" placeholder="请输入账号" />
          </el-form-item>
          <el-form-item label="昵称" prop="nickName">
            <el-input v-model="form.nickName" placeholder="请输入昵称" />
          </el-form-item>
          <el-form-item label="邮箱" prop="email">
            <el-input v-model="form.email" placeholder="请输入邮箱，用于接收激活邮件" />
          </el-form-item>
          <el-form-item label="密码" prop="password">
            <el-input v-model="form.password" type="password" show-password placeholder="8-32 位，至少包含三类字符" />
          </el-form-item>
          <el-form-item label="确认密码" prop="confirmPassword">
            <el-input v-model="form.confirmPassword" type="password" show-password placeholder="请再次输入密码" @keyup.enter="handleSubmit" />
          </el-form-item>
          <el-form-item v-if="captchaEnabled" label="验证码" prop="captchaValue">
            <ImageCaptcha
              v-model:captcha-id="form.captchaId"
              v-model:captcha-value="form.captchaValue"
              @enter="handleSubmit"
            />
          </el-form-item>
          <el-button class="submit-btn" type="primary" :loading="loading" :disabled="enabled === null" @click="handleSubmit">
            注册
          </el-button>
          <div class="form-links">
            <el-link type="primary" underline="never" @click="router.replace('/login')">
              已有账号？去登录
            </el-link>
          </div>
        </el-form>
      </template>
    </div>
  </div>
</template>

<style scoped>
.view {
  overflow: auto;
  display: flex;
  align-items: center;
  justify-content: center;

  width: 100%;
  height: 100%;

  background: var(--el-bg-color-page);

  .form {
    width: 440px;
    padding: 32px;
    border-radius: 8px;
    background: var(--el-bg-color);

    .form-header {
      font-size: 56px;
      color: var(--el-color-primary);
      text-align: center;
    }

    .form-title {
      margin: 8px 0 24px;
      font-size: 20px;
      font-weight: 600;
      text-align: center;
    }

    .submit-btn {
      width: 100%;
      margin-top: 8px;
    }

    .result-actions {
      display: flex;
      gap: 12px;
      justify-content: center;
    }

    .form-links {
      display: flex;
      justify-content: flex-end;
      margin-top: 12px;
    }
  }
}
</style>
