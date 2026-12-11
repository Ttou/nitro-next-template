<script setup lang="ts">
/**
 * 审批处理弹窗：同意或驳回当前待办任务。
 *
 * 驳回意见必填（后端同样校验），同意意见可选；处理成功后由列表页刷新数据。
 */
import { ElMessage, ElNotification } from 'element-plus'
import { computed, ref } from 'vue'

defineOptions({
  name: 'ApprovalActionDialog',
})

const emit = defineEmits<{
  success: []
}>()

const visible = ref(false)
const loading = ref(false)
const taskId = ref('')
const nodeName = ref('')
const mode = ref<'approve' | 'reject'>('approve')
const comment = ref('')

const title = computed(() => mode.value === 'approve'
  ? '同意审批'
  : '驳回审批')

/** 打开弹窗：mode 决定默认选中「同意」还是「驳回」 */
function open(target: { taskId: string, nodeName: string }, action: 'approve' | 'reject' = 'approve') {
  taskId.value = target.taskId
  nodeName.value = target.nodeName
  mode.value = action
  comment.value = ''
  visible.value = true
}

async function confirm() {
  if (mode.value === 'reject' && !comment.value.trim()) {
    ElMessage.warning('请填写驳回意见')
    return
  }

  try {
    loading.value = true

    if (mode.value === 'approve') {
      await Apis.ApprovalTask.approve({
        pathParams: { id: taskId.value },
        data: { comment: comment.value.trim() || undefined },
      })
    }
    else {
      await Apis.ApprovalTask.reject({
        pathParams: { id: taskId.value },
        data: {
          comment: comment.value.trim(),
        },
      })
    }

    visible.value = false
    ElNotification.success({
      title: '通知',
      message: mode.value === 'approve'
        ? '已同意'
        : '已驳回',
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
  <el-dialog v-model="visible" :title="title" width="480px" destroy-on-close>
    <el-form label-width="90px">
      <el-form-item label="审批节点">
        {{ nodeName }}
      </el-form-item>
      <el-form-item label="处理方式">
        <el-radio-group v-model="mode">
          <el-radio value="approve">
            同意
          </el-radio>
          <el-radio value="reject">
            驳回
          </el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="审批意见" :required="mode === 'reject'">
        <el-input
          v-model="comment"
          type="textarea"
          :rows="3"
          maxlength="500"
          show-word-limit
          :placeholder="mode === 'reject' ? '请填写驳回意见' : '可选'"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">
        取消
      </el-button>
      <el-button :type="mode === 'approve' ? 'primary' : 'danger'" :loading="loading" @click="confirm">
        确定
      </el-button>
    </template>
  </el-dialog>
</template>
