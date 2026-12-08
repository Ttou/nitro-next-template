<script setup lang="ts">
/**
 * 重置密码页：用户通过邮件链接进入，凭 URL 中的 token 设置新密码。
 */
import type { FormInstance } from 'element-plus'
import { Icon } from '@iconify/vue'
import { ElMessage } from 'element-plus'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ResetPasswordReqDto } from '~shared/dtos'
import { validatorFormRules } from '~web/utils'

defineOptions({
  name: 'ResetPasswordView',
})

const route = useRoute()
const router = useRouter()

/** 重置令牌来自邮件链接，后续校验与提交都依赖它 */
const token = computed(() => typeof route.query.token === 'string'
  ? route.query.token
  : '')
const loading = ref(false)
const formRef = ref<FormInstance>()
const form = ref({
  newPassword: '',
  confirmPassword: '',
})
const rules = validatorFormRules(ResetPasswordReqDto, {
  model: () => ({
    ...form.value,
    token: token.value,
  }),
})

/** 先确认 token 有效再校验表单，重置成功后回到登录页用新密码登录 */
async function handleSubmit() {
  if (!token.value) {
    ElMessage.error('重置链接无效，请重新发起找回密码')
    return
  }

  const valid = await formRef.value?.validate().catch(() => false)

  if (!valid) {
    return
  }

  try {
    loading.value = true

    const result = await Apis.Auth.resetPassword({
      data: {
        token: token.value,
        ...form.value,
      },
    })

    ElMessage.success(result.message)

    await router.replace('/login')
  }
  catch {}
  finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="view">
    <div class="form">
      <div class="form-header">
        <Icon icon="ep:lock" />
      </div>
      <div class="form-title">
        重置密码
      </div>
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" size="large">
        <el-form-item label="新密码" prop="newPassword">
          <el-input v-model="form.newPassword" type="password" show-password placeholder="请输入新密码" />
        </el-form-item>
        <el-form-item label="确认密码" prop="confirmPassword">
          <el-input v-model="form.confirmPassword" type="password" show-password placeholder="请再次输入新密码" @keyup.enter="handleSubmit" />
        </el-form-item>
        <el-button class="submit-btn" type="primary" :loading="loading" @click="handleSubmit">
          确认重置
        </el-button>
      </el-form>
    </div>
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

  .form {
    width: 420px;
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
    }
  }
}
</style>
