<script setup lang="ts">
/**
 * 审批加签弹窗：给当前节点追加会签人，追加后节点需全部审批人同意才推进。
 *
 * 候选人来自 `task/signerCandidates`（只含 ID 与昵称），审批人无需用户管理权限。
 */
import type { ApprovalTransferCandidateDto } from '~web/apis/globals'
import { ElMessage, ElNotification } from 'element-plus'
import { ref } from 'vue'

defineOptions({
  name: 'ApprovalAddSignerDialog',
})

const emit = defineEmits<{
  success: []
}>()

const visible = ref(false)
const loading = ref(false)
const candidateLoading = ref(false)
const taskId = ref('')
const nodeName = ref('')
const approverIds = ref<string[]>([])
const comment = ref('')
const candidates = ref<ApprovalTransferCandidateDto[]>([])

async function loadCandidates(keyword = '') {
  try {
    candidateLoading.value = true
    const list = await Apis.ApprovalTask.signerCandidates({
      params: {
        keyword: keyword || undefined,
      },
    })
    const selectedIds = new Set(approverIds.value)
    const retained = candidates.value.filter(candidate =>
      selectedIds.has(candidate.id) && !list.some(item => item.id === candidate.id))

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

/** 打开弹窗：每次重新拉候选人，避免加签给已停用的账号 */
async function open(target: { taskId: string, nodeName: string }) {
  taskId.value = target.taskId
  nodeName.value = target.nodeName
  approverIds.value = []
  comment.value = ''
  visible.value = true
  await loadCandidates()
}

async function confirm() {
  if (approverIds.value.length === 0) {
    ElMessage.warning('请选择加签审批人')
    return
  }

  try {
    loading.value = true

    await Apis.ApprovalTask.addSigner({
      pathParams: { id: taskId.value },
      data: {
        approverIds: approverIds.value,
        comment: comment.value.trim() || undefined,
      },
    })

    visible.value = false
    ElNotification.success({
      title: '通知',
      message: '加签成功',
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
  <el-dialog v-model="visible" title="审批加签" width="480px" destroy-on-close>
    <el-form label-width="90px">
      <el-form-item label="审批节点">
        {{ nodeName }}
      </el-form-item>
      <el-form-item label="加签审批人" required>
        <el-select
          v-model="approverIds"
          multiple
          filterable
          remote
          collapse-tags
          :remote-method="loadCandidates"
          :loading="candidateLoading"
          placeholder="请选择加签审批人"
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
      <el-form-item label="加签说明">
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
    <div class="approval-add-signer__hint">
      加签后当前节点需全部审批人同意才会推进
    </div>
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

<style scoped>
.approval-add-signer__hint {
  padding-left: 90px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
