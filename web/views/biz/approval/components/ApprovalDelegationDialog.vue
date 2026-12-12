<script setup lang="ts">
/**
 * 审批委托弹窗：维护单条委托规则（代理人、生效时间段、启用开关、备注）。
 *
 * 代理人来自 `delegation/candidates`，只暴露 ID 与昵称；
 * 规则生效后只影响新产生的待办，已存在的待办仍可用「转交」处理。
 */
import type { ApprovalDelegationCandidateDto } from '~web/apis/globals'
import dayjs from 'dayjs'
import { ElMessage, ElNotification } from 'element-plus'
import { ref } from 'vue'
import { YesOrNoEnum } from '~shared/enums'

/** 列表行里弹窗需要的字段 */
interface DelegationRow {
  id: string
  delegateId: string
  beginTime: string | Date
  endTime: string | Date
  remark?: string | null
  isAvailable: string
}

defineOptions({
  name: 'ApprovalDelegationDialog',
})

const emit = defineEmits<{
  success: []
}>()

const visible = ref(false)
const loading = ref(false)
const candidateLoading = ref(false)
const recordId = ref('')
const delegateId = ref('')
const timeRange = ref<[string, string] | null>(null)
const remark = ref('')
const isAvailable = ref(true)
const candidates = ref<ApprovalDelegationCandidateDto[]>([])

async function loadCandidates(keyword = '') {
  try {
    candidateLoading.value = true
    const list = await Apis.ApprovalDelegation.candidates({
      params: {
        keyword: keyword || undefined,
      },
    })
    const selected = candidates.value.find(candidate => candidate.id === delegateId.value)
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

/** 打开弹窗：传 row 为编辑，不传为新增 */
async function open(row?: DelegationRow) {
  recordId.value = row?.id ?? ''
  delegateId.value = row?.delegateId ?? ''
  timeRange.value = row
    ? [
        dayjs(row.beginTime).format('YYYY-MM-DD HH:mm:ss'),
        dayjs(row.endTime).format('YYYY-MM-DD HH:mm:ss'),
      ]
    : null
  remark.value = row?.remark ?? ''
  isAvailable.value = row
    ? row.isAvailable === YesOrNoEnum.YES
    : true
  visible.value = true
  await loadCandidates()
}

async function confirm() {
  if (!delegateId.value) {
    ElMessage.warning('请选择代理人')
    return
  }

  if (!timeRange.value) {
    ElMessage.warning('请选择生效时间段')
    return
  }

  const [beginTime, endTime] = timeRange.value

  if (dayjs(endTime).valueOf() <= dayjs(beginTime).valueOf()) {
    ElMessage.warning('结束时间必须晚于开始时间')
    return
  }

  const data = {
    delegateId: delegateId.value,
    beginTime: dayjs(beginTime).toISOString(),
    endTime: dayjs(endTime).toISOString(),
    remark: remark.value.trim() || undefined,
    isAvailable: isAvailable.value
      ? YesOrNoEnum.YES
      : YesOrNoEnum.NO,
  }

  try {
    loading.value = true

    if (recordId.value) {
      await Apis.ApprovalDelegation.update({
        data: {
          id: recordId.value,
          ...data,
        },
      })
    }
    else {
      await Apis.ApprovalDelegation.create({ data })
    }

    visible.value = false
    ElNotification.success({
      title: '通知',
      message: recordId.value
        ? '修改成功'
        : '新增成功',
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
  <el-dialog v-model="visible" :title="recordId ? '编辑委托' : '新增委托'" width="520px" destroy-on-close>
    <el-form label-width="90px">
      <el-form-item label="代理人" required>
        <el-select
          v-model="delegateId"
          filterable
          remote
          :remote-method="loadCandidates"
          :loading="candidateLoading"
          placeholder="请选择代理人"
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
      <el-form-item label="生效时间" required>
        <el-date-picker
          v-model="timeRange"
          type="datetimerange"
          value-format="YYYY-MM-DD HH:mm:ss"
          start-placeholder="开始时间"
          end-placeholder="结束时间"
          style="width: 100%"
        />
      </el-form-item>
      <el-form-item label="是否启用">
        <el-switch v-model="isAvailable" />
      </el-form-item>
      <el-form-item label="备注">
        <el-input
          v-model="remark"
          type="textarea"
          :rows="3"
          maxlength="200"
          show-word-limit
          placeholder="可选，如外出 / 休假说明"
        />
      </el-form-item>
    </el-form>
    <div class="approval-delegation__hint">
      委托生效后，新产生的待办会转给代理人；已存在的待办不受影响，可在待办中「转交」。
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
.approval-delegation__hint {
  padding-left: 90px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
</style>
