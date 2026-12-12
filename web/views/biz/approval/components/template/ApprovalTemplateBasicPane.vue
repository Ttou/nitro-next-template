<script setup lang="ts">
/**
 * 模板基本信息：标识、名称、分类、启停、抄送人与备注。
 *
 * 表单对象由父组件持有，这里通过 `v-model:basic-form` / `v-model:cc-user-ids`
 * 共享同一份响应式数据，保存与未保存检测仍由父组件负责。
 */
import type { BasicForm, SelectOption } from './approval-template.shared'

defineProps<{
  isEdit: boolean
  categoryOptions: SelectOption[]
  userOptions: SelectOption[]
}>()

const basicForm = defineModel<BasicForm>('basicForm', {
  required: true,
})
const ccUserIds = defineModel<string[]>('ccUserIds', {
  required: true,
})
</script>

<template>
  <div class="template-section__hint template-pane__hint">
    模板标识创建后不可修改
  </div>
  <el-form :model="basicForm" label-width="90px">
    <el-row :gutter="16">
      <el-col :span="12">
        <el-form-item label="模板标识" required>
          <el-input v-model="basicForm.templateKey" :disabled="isEdit" placeholder="如 leave，创建后不可修改" />
        </el-form-item>
      </el-col>
      <el-col :span="12">
        <el-form-item label="模板名称" required>
          <el-input v-model="basicForm.templateName" placeholder="如 请假申请" />
        </el-form-item>
      </el-col>
      <el-col :span="12">
        <el-form-item label="分类" required>
          <el-select
            v-model="basicForm.category"
            filterable
            allow-create
            default-first-option
            placeholder="选择或输入分类"
            style="width: 100%"
          >
            <el-option
              v-for="item in categoryOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
      </el-col>
      <el-col :span="12">
        <el-form-item label="是否启用">
          <el-switch v-model="basicForm.isAvailable" />
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="抄送人">
          <el-select v-model="ccUserIds" multiple filterable collapse-tags placeholder="发起后知会这些用户，不参与审批" style="width: 100%">
            <el-option
              v-for="item in userOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
      </el-col>
      <el-col :span="24">
        <el-form-item label="备注">
          <el-input v-model="basicForm.remark" type="textarea" :rows="2" maxlength="255" show-word-limit />
        </el-form-item>
      </el-col>
    </el-row>
  </el-form>
</template>
