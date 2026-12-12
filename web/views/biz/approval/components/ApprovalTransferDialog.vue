<script setup lang="ts">
/**
 * 审批转交弹窗：把当前待办改派给其他用户。
 *
 * 候选人来自 `task/transferCandidates`（只含 ID 与昵称），审批人无需用户管理权限。
 */
import { ElMessage, ElNotification } from 'element-plus'
import { ref } from 'vue'

defineOptions({
  name: 'ApprovalTransferDialog',
})

const emit = defineEmits<{
  success: []
}>()

const visible = ref(false)
const loading = ref(false)
const candidateLoading = ref(false)
const taskId = ref('')
const nodeName = ref('')
const targetUserId = ref('')
const comment = ref('')
const candidates = ref<{ id: string, nickName: string }[]>([])

async function loadCandidates(keyword = '') {
  try {
    candidateLoading.value = true
    const list = await Apis.ApprovalTask.transferCandidates({
      params: {
        keyword: keyword || undefined,
      },
    })
    const selected = candidates.value.find(candidate => candidate.id === targetUserId.value)
    const retained = selected && !list.some(item => item.id === selected.id)
      ? [
          selected,
        ]
      : []

    candidates.value = [
      ...retained,
      ...list,
    ]
  }
  catch {
    candidates.value = []
  }
  finally {
    candidateLoading.value = false
  }
}

/** 打开弹窗：每次重新拉候选人，避免误转给已停用的账号 */
async function open(target: { taskId: string, nodeName: string }) {
  taskId.value = target.taskId
  nodeName.value = target.nodeName
  targetUserId.value = ''
  comment.value = ''
  visible.value = true
  await loadCandidates()
}

async function confirm() {
  if (!targetUserId.value) {
    ElMessage.warning('请选择转交对象')
    return
  }

  try {
    loading.value = true

    await Apis.ApprovalTask.transfer({
      pathParams: { id: taskId.value },
      data: {
        targetUserId: targetUserId.value,
        comment: comment.value.trim() || undefined,
      },
    })

    visible.value = false
    ElNotification.success({
      title: '通知',
      message: '转交成功',
    })
    emit('success')
  }
  catch {}
  finally {
    loading.value = false
  }
}

defineExpose({
  open,
})
</script>

<template>
  <el-dialog v-model="visible" title="转交审批" width="480px" destroy-on-close>
    <el-form label-width="90px">
      <el-form-item label="审批节点">
        {{ nodeName }}
      </el-form-item>
      <el-form-item label="转交对象" required>
        <el-select
          v-model="targetUserId"
          filterable
          remote
          clearable
          :remote-method="loadCandidates"
          :loading="candidateLoading"
          placeholder="请选择转交对象"
          style="width: 100%"
        >
          <el-option
            v-for="item in candidates"
            :key="item.id"
            :label="item.nickName"
            :value="item.id"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="转交说明">
        <el-input
          v-model="comment"
          type="textarea"
          :rows="3"
          maxlength="500"
          show-word-limit
          placeholder="可选"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">
        取消
      </el-button>
      <el-button type="primary" :loading="loading" @click="confirm">
        确定
      </el-button>
    </template>
  </el-dialog>
</template>
