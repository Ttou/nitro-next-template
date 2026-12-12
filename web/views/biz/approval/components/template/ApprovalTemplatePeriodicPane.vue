<script setup lang="ts">
/**
 * 周期性发起：开关、cron（含秒）与固定发起人。
 */
import type { PeriodicForm, SelectOption } from './approval-template.shared'
import { CronElementPlus } from '@vue-js-cron/element-plus'
import { DEFAULT_CRON_EXPRESSION } from './approval-template.shared'
import '@vue-js-cron/element-plus/dist/element-plus.css'

defineProps<{
  userOptions: SelectOption[]
}>()

const periodic = defineModel<PeriodicForm>('periodic', {
  required: true,
})

/** 开启周期性发起时补默认 cron，避免编辑器拿到空值无法解析 */
function handleToggle(enabled: boolean) {
  if (enabled && !periodic.value.cron.trim()) {
    periodic.value.cron = DEFAULT_CRON_EXPRESSION
  }
}
</script>

<template>
  <div class="template-section__header">
    <span class="template-section__hint">关闭时不会自动发起；启用后按 cron 用表单默认值生成审批单，必填项需在设计器里配置默认值</span>
    <el-switch v-model="periodic.enabled" @change="handleToggle" />
  </div>
  <el-form v-if="periodic.enabled" :model="periodic" label-width="100px">
    <el-row :gutter="16">
      <el-col :span="24">
        <el-form-item label="Cron 表达式" required>
          <CronElementPlus
            v-model="periodic.cron"
            :format="{ inherit: 'crontab', seconds: true }"
            locale="zh"
            :cols="{ second: 6, minute: 6, hour: 4, day: 7 }"
            :button-props="{ plain: true }"
          />
        </el-form-item>
      </el-col>
      <el-col :span="12">
        <el-form-item label="发起人" required>
          <el-select v-model="periodic.applicantId" filterable placeholder="自动生成申请单的申请人" style="width: 100%">
            <el-option
              v-for="item in userOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
      </el-col>
    </el-row>
    <div class="template-section__hint">
      按 Asia/Shanghai 时区解析 cron；自动生成时使用表单默认值，含「发起人自选」节点的模板不支持
    </div>
  </el-form>
</template>
