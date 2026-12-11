<script setup lang="ts">
/**
 * 发起审批弹窗：选择启用中的模板，用 form-create 渲染模板设计出的表单。
 *
 * 表单规则由模板保存（设计器产出），这里只负责渲染、前端校验与取值；
 * 服务端会按同一份规则再做一次兜底校验。
 */
import type { IApprovalFormRule, IApprovalFormValue } from '~shared/types'
import type { SysApprovalTemplateEntityDto } from '~web/apis/globals'
import { ElMessage, ElNotification } from 'element-plus'
import { computed, ref } from 'vue'
import { withApprovalUploadRules } from '../upload'

defineOptions({
  name: 'ApprovalSubmitDialog',
})

const emit = defineEmits<{
  success: []
}>()

const visible = ref(false)
const loading = ref(false)
const templateLoading = ref(false)
const templates = ref<SysApprovalTemplateEntityDto[]>([])
const selectedTemplateId = ref('')
const title = ref('')
const rules = ref<IApprovalFormRule[]>([])
const fapi = ref<{ validate: () => Promise<unknown>, formData: () => Record<string, unknown> }>()

/** 只保留表单控件，隐藏 form-create 自带的提交 / 重置按钮 */
const formOption = {
  form: {
    labelWidth: '110px',
    labelPosition: 'right',
  },
  submitBtn: false,
  resetBtn: false,
}

const template = computed(() => templates.value.find(item => item.id === selectedTemplateId.value))

async function loadTemplates() {
  try {
    templateLoading.value = true
    templates.value = await Apis.ApprovalInstance.availableTemplate()
    selectedTemplateId.value = templates.value[0]?.id ?? ''
    applyTemplateRules()
  }
  catch {
    templates.value = []
    rules.value = []
  }
  finally {
    templateLoading.value = false
  }
}

/** 切换模板后替换整份规则，form-create 会按新规则重建表单；上传规则在这里接上存储直传 */
function applyTemplateRules() {
  rules.value = withApprovalUploadRules(template.value?.formSchema ?? [])
}

function handleTemplateChange() {
  applyTemplateRules()
}

/** 打开弹窗并重新拉取可用模板 */
async function open() {
  visible.value = true
  title.value = ''
  templates.value = []
  selectedTemplateId.value = ''
  rules.value = []
  await loadTemplates()
}

async function confirm() {
  if (!selectedTemplateId.value) {
    ElMessage.warning('请选择审批模板')
    return
  }

  if (rules.value.length === 0) {
    ElMessage.warning('该模板还没有配置表单，请联系管理员')
    return
  }

  const valid = await fapi.value
    ?.validate()
    .then(() => true)
    .catch(() => false)

  if (!valid) {
    return
  }

  try {
    loading.value = true

    await Apis.ApprovalInstance.submit({
      data: {
        templateId: selectedTemplateId.value,
        title: title.value.trim() || undefined,
        formData: (fapi.value?.formData() ?? {}) as IApprovalFormValue,
      },
    })

    visible.value = false
    ElNotification.success({
      title: '通知',
      message: '发起成功',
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
  <el-dialog v-model="visible" title="发起审批" width="680px" destroy-on-close>
    <div v-loading="templateLoading">
      <el-form label-width="110px">
        <el-form-item label="审批模板" required>
          <el-select
            v-model="selectedTemplateId"
            placeholder="请选择审批模板"
            style="width: 100%"
            @change="handleTemplateChange"
          >
            <el-option
              v-for="item in templates"
              :key="item.id"
              :label="item.templateName"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="标题">
          <el-input v-model="title" maxlength="128" show-word-limit placeholder="留空则自动生成" />
        </el-form-item>
      </el-form>

      <el-empty v-if="!templateLoading && templates.length === 0" description="没有可用的审批模板，请联系管理员" :image-size="60" />

      <form-create
        v-if="rules.length > 0"
        v-model:api="fapi"
        :rule="rules"
        :option="formOption"
      />
    </div>
    <template #footer>
      <el-button @click="visible = false">
        取消
      </el-button>
      <el-button type="primary" :loading="loading" :disabled="templates.length === 0" @click="confirm">
        提交
      </el-button>
    </template>
  </el-dialog>
</template>
