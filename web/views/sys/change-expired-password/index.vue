<script setup lang="ts">
/**
 * 密码过期强制修改页：用户登录后若密码过期会被引导至此，修改成功后强制重新登录。
 */
import type { FormInstance } from 'element-plus'
import { Icon } from '@iconify/vue'
import { ElMessage } from 'element-plus'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { updateCurrentUserPasswordReqSchema } from '~shared/dtos'
import { useUserStore } from '~web/store'
import { zodFormRules } from '~web/utils'

defineOptions({
  name: 'ChangeExpiredPasswordView',
})

const router = useRouter()
const userStore = useUserStore()

const loading = ref(false)
const formRef = ref<FormInstance>()
const form = ref({
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
})
// 传入 model 供 schema 校验新旧密码及两次输入是否一致
const rules = zodFormRules(updateCurrentUserPasswordReqSchema(), {
  model: () => form.value,
})

/** 修改密码成功后清除登录态并跳转登录页，确保新密码生效 */
async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)

  if (!valid) {
    return
  }

  try {
    loading.value = true

    await Apis.CurrentUser.updatePassword({
      data: form.value,
    })

    ElMessage.success('密码修改成功，请重新登录')

    try {
      await userStore.logout()
    }
    catch {}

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
        <Icon icon="ep:warning" />
      </div>
      <div class="form-title">
        密码已过期
      </div>
      <p class="form-tip">
        为了账号安全，请先修改密码后再继续使用系统。
      </p>
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" size="large">
        <el-form-item label="当前密码" prop="oldPassword">
          <el-input v-model="form.oldPassword" type="password" show-password placeholder="请输入当前密码" />
        </el-form-item>
        <el-form-item label="新密码" prop="newPassword">
          <el-input v-model="form.newPassword" type="password" show-password placeholder="8-32 位，至少包含三类字符" />
        </el-form-item>
        <el-form-item label="确认密码" prop="confirmPassword">
          <el-input v-model="form.confirmPassword" type="password" show-password placeholder="请再次输入新密码" @keyup.enter="handleSubmit" />
        </el-form-item>
        <el-button class="submit-btn" type="primary" :loading="loading" @click="handleSubmit">
          修改密码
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
    width: 440px;
    padding: 32px;
    background: var(--el-bg-color);
    border-radius: 8px;

    .form-header {
      font-size: 56px;
      color: var(--el-color-warning);
      text-align: center;
    }

    .form-title {
      margin: 8px 0 8px;
      font-size: 20px;
      font-weight: 600;
      text-align: center;
    }

    .form-tip {
      margin: 0 0 24px;
      font-size: 13px;
      color: var(--el-text-color-secondary);
      text-align: center;
    }

    .submit-btn {
      width: 100%;
    }
  }
}
</style>
