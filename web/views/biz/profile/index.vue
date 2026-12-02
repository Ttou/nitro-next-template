<script setup lang="ts">
/**
 * 个人中心页：展示当前登录用户资料，并提供编辑资料、修改密码与刷新入口。
 */
import { Icon } from '@iconify/vue'
import { ElAvatar } from 'element-plus'
import { onMounted, ref, useTemplateRef } from 'vue'
import { UpdatePassword, UpdateProfile } from '~web/components'
import { useUserStore } from '~web/store'

defineOptions({
  name: 'ProfileView',
})

const userStore = useUserStore()
const loading = ref(false)
const profile = ref<Record<string, any>>({})
const updateProfileRef = useTemplateRef<{ open: () => void }>('updateProfileRef')
const updatePasswordRef = useTemplateRef<{ open: () => void }>('updatePasswordRef')

/** 拉取当前用户资料；编辑资料/修改密码成功后也会调用以同步展示 */
async function loadProfile() {
  loading.value = true

  try {
    profile.value = await Apis.CurrentUser.getProfile()
  }
  finally {
    loading.value = false
  }
}

onMounted(loadProfile)
</script>

<template>
  <div class="auto-page">
    <el-card v-loading="loading" shadow="never">
      <div class="profile">
        <ElAvatar :size="88" :src="profile.avatar ?? undefined">
          {{ profile.nickName?.slice(0, 1) ?? profile.userName?.slice(0, 1) }}
        </ElAvatar>

        <div class="profile__main">
          <div class="profile__name">
            {{ profile.nickName ?? profile.userName }}
          </div>
          <div class="profile__account">
            @{{ profile.userName }}
          </div>
          <div class="profile__roles">
            {{ userStore.user?.roleNames?.join(' / ') || '普通用户' }}
          </div>
        </div>

        <div class="profile__actions">
          <el-button type="primary" @click="updateProfileRef?.open()">
            <template #icon>
              <Icon icon="ep:edit" />
            </template>
            编辑资料
          </el-button>
          <el-button @click="updatePasswordRef?.open()">
            <template #icon>
              <Icon icon="ep:lock" />
            </template>
            修改密码
          </el-button>
          <el-button @click="loadProfile">
            <template #icon>
              <Icon icon="ep:refresh" />
            </template>
            刷新
          </el-button>
        </div>
      </div>

      <el-descriptions :column="2" border class="profile__info">
        <el-descriptions-item label="账号">
          {{ profile.userName }}
        </el-descriptions-item>
        <el-descriptions-item label="昵称">
          {{ profile.nickName }}
        </el-descriptions-item>
        <el-descriptions-item label="邮箱">
          {{ profile.email || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="手机号码">
          {{ profile.phone || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="创建时间">
          {{ profile.createdAt || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="账号状态">
          {{ profile.isAvailable === '1' ? '正常' : '禁用' }}
        </el-descriptions-item>
      </el-descriptions>
    </el-card>

    <UpdateProfile ref="updateProfileRef" />
    <UpdatePassword ref="updatePasswordRef" />
  </div>
</template>

<style scoped>
.profile {
  display: flex;
  gap: 24px;
  align-items: center;

  padding-bottom: 24px;
  border-bottom: 1px solid var(--el-border-color-lighter);

  .profile__main {
    flex: 1;
    min-width: 0;

    .profile__name {
      font-size: 22px;
      font-weight: 600;
    }

    .profile__account {
      margin-top: 4px;
      color: var(--el-text-color-secondary);
    }

    .profile__roles {
      margin-top: 8px;
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }

  .profile__actions {
    display: flex;
    gap: 12px;
  }
}

.profile__info {
  margin-top: 24px;
}
</style>
