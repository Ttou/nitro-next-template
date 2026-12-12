<script setup lang="ts">
/**
 * 流程节点配置面板：选中审批节点后编辑名称、审批人、多人模式、转交与条件。
 *
 * 面板只向外发 patch，由画布统一更新节点数据与历史记录。
 */
import type { Node } from '@xyflow/vue'
import type { IApprovalConditionOperatorEnum } from '~shared/enums'
import type { IApprovalFlowNodeData, IApprovalNodeCondition } from '~shared/types'
import type { ConditionFieldOption, SelectOption } from '../approval-template.shared'
import { ApprovalConditionOperatorEnum, ApprovalMultiModeEnum } from '~shared/enums'
import {
  APPROVER_TYPE_OPTIONS,
  isMultiValueOperator,
  isNumericOperator,
  needsConditionValue,
  readConditionValues,
} from '../approval-template.shared'

const props = defineProps<{
  node: Node<IApprovalFlowNodeData> | null
  userOptions: SelectOption[]
  roleOptions: SelectOption[]
  conditionFieldOptions: ConditionFieldOption[]
}>()

const emit = defineEmits<{
  update: [patch: Partial<IApprovalFlowNodeData>]
  remove: []
}>()

/** 审批人候选：按节点类型切换用户 / 角色 */
function approverOptions(type?: string) {
  return type === 'ROLE'
    ? props.roleOptions
    : props.userOptions
}

/** 当前字段的可选值：单选 / 多选 / 下拉控件才有 */
function conditionValueOptions(field?: string) {
  return field
    ? props.conditionFieldOptions.find(item => item.value === field)?.options ?? []
    : []
}

/** 条件对象只做 UI 编辑，不完整时交给保存校验拦截 */
function updateCondition(patch: {
  field?: string
  operator?: IApprovalConditionOperatorEnum | ''
  value?: string | string[]
}) {
  const current = props.node?.data.condition
  const condition: Record<string, unknown> = {
    field: patch.field ?? current?.field ?? '',
    operator: patch.operator ?? current?.operator ?? '',
  }

  // 显式传 value 才覆盖，传 undefined 表示清空比较值
  if (Object.hasOwn(patch, 'value')) {
    if (patch.value !== undefined) {
      condition.value = patch.value
    }
  }
  else if (current?.value !== undefined) {
    condition.value = current.value
  }

  emit('update', { condition: condition as unknown as IApprovalNodeCondition })
}

function handleConditionField(field: string) {
  if (!field) {
    emit('update', { condition: null })

    return
  }

  updateCondition({
    field,
    operator: '',
    value: undefined,
  })
}

function handleConditionOperator(operator: IApprovalConditionOperatorEnum | '') {
  updateCondition({
    operator,
    value: needsConditionValue(operator)
      ? isMultiValueOperator(operator)
        ? []
        : ''
      : undefined,
  })
}

function handleConditionValue(value: unknown) {
  const operator = props.node?.data.condition?.operator ?? ''
  let nextValue: string | string[]

  if (isMultiValueOperator(operator)) {
    const list = Array.isArray(value)
      ? value
      : [value]

    nextValue = list
      .filter(Boolean)
      .map(item => String(item))
  }
  else {
    nextValue = String(value ?? '')
  }

  updateCondition({
    value: nextValue,
  })
}

/** 多值条件回显成数组，单值回显成字符串 */
function conditionSelectValue() {
  const value = props.node?.data.condition?.value

  if (isMultiValueOperator(props.node?.data.condition?.operator ?? '')) {
    if (Array.isArray(value)) {
      return value
    }

    return typeof value === 'string'
      ? readConditionValues(value)
      : []
  }

  return Array.isArray(value)
    ? value[0] ?? ''
    : value ?? ''
}

function conditionTextValue() {
  const value = props.node?.data.condition?.value

  return Array.isArray(value)
    ? value.join(',')
    : value ?? ''
}
</script>

<template>
  <div class="flow-config">
    <template v-if="node && node.type === 'approval'">
      <div class="flow-config__title">
        节点配置
      </div>
      <el-form :model="node.data" label-width="84px" size="small">
        <el-form-item label="节点名称" required>
          <el-input
            :model-value="node.data.name"
            placeholder="如 部门审批"
            @update:model-value="emit('update', { name: $event })"
          />
        </el-form-item>
        <el-form-item label="审批人类型">
          <el-select
            :model-value="node.data.approverType"
            @update:model-value="emit('update', { approverType: $event, approverValues: [] })"
          >
            <el-option
              v-for="item in APPROVER_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="审批人" required>
          <span v-if="node.data.approverType === 'SELF_SELECT'" class="flow-config__hint">发起时由申请人选择</span>
          <span v-else-if="node.data.approverType === 'DEPT_LEADER'" class="flow-config__hint">发起人所在部门负责人</span>
          <el-select
            v-else
            :model-value="node.data.approverValues ?? []"
            multiple
            filterable
            collapse-tags
            @update:model-value="emit('update', { approverValues: $event })"
          >
            <el-option
              v-for="item in approverOptions(node.data.approverType)"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="多人审批">
          <el-select
            :model-value="node.data.multiMode"
            @update:model-value="emit('update', { multiMode: $event })"
          >
            <el-option
              v-for="item in ApprovalMultiModeEnum.items"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="允许转交">
          <el-switch
            :model-value="node.data.allowTransfer !== false"
            @update:model-value="emit('update', { allowTransfer: $event })"
          />
        </el-form-item>
        <el-divider content-position="left">
          节点条件
        </el-divider>
        <el-form-item label="条件字段">
          <el-select
            :model-value="node.data.condition?.field ?? ''"
            placeholder="无条件"
            clearable
            filterable
            @update:model-value="handleConditionField($event)"
          >
            <el-option
              v-for="item in conditionFieldOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <template v-if="node.data.condition?.field">
          <el-form-item label="运算符">
            <el-select
              :model-value="node.data.condition?.operator ?? ''"
              placeholder="运算符"
              @update:model-value="handleConditionOperator($event)"
            >
              <el-option
                v-for="item in ApprovalConditionOperatorEnum.items"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item v-if="needsConditionValue(node.data.condition?.operator ?? '')" label="比较值">
            <el-select
              v-if="conditionValueOptions(node.data.condition?.field).length > 0"
              :model-value="conditionSelectValue()"
              :multiple="isMultiValueOperator(node.data.condition?.operator ?? '')"
              clearable
              filterable
              placeholder="比较值"
              @update:model-value="handleConditionValue($event)"
            >
              <el-option
                v-for="item in conditionValueOptions(node.data.condition?.field)"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
            <el-input
              v-else
              :model-value="conditionTextValue()"
              :type="isNumericOperator(node.data.condition?.operator ?? '') ? 'number' : 'text'"
              :placeholder="isNumericOperator(node.data.condition?.operator ?? '') ? '数字' : '比较值，多值用逗号分隔'"
              @update:model-value="handleConditionValue($event)"
            />
          </el-form-item>
        </template>
      </el-form>
      <el-button class="flow-config__remove" type="danger" plain size="small" @click="emit('remove')">
        删除节点
      </el-button>
    </template>
    <el-empty v-else description="选中审批节点后可配置" :image-size="72" />
  </div>
</template>
