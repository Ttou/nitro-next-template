<script setup lang="ts">
/**
 * 审批节点设计：节点顺序、审批人类型与取值、多人模式、转交开关与条件。
 *
 * 节点数组由父组件通过 `v-model:nodes` 持有；条件字段候选来自表单设计器，
 * 由父组件传入，下拉展开时通知父组件刷新。
 */
import type { ConditionFieldOption, NodeRow, SelectOption } from './approval-template.shared'
import { ApprovalConditionOperatorEnum, ApprovalMultiModeEnum } from '~shared/enums'
import {
  APPROVER_TYPE_OPTIONS,
  createNodeRow,
  isMultiValueOperator,
  isNumericOperator,
  needsConditionValue,
  readConditionValues,
  writeConditionValues,
} from './approval-template.shared'

const props = defineProps<{
  userOptions: SelectOption[]
  roleOptions: SelectOption[]
  conditionFieldOptions: ConditionFieldOption[]
}>()

const emit = defineEmits<{
  refreshConditionFields: []
}>()

const nodes = defineModel<NodeRow[]>('nodes', {
  required: true,
})

/** 审批人候选：按节点类型切换用户 / 角色 */
function approverOptions(type: string) {
  return type === 'ROLE'
    ? props.roleOptions
    : props.userOptions
}

/** 当前字段的可选值：单选 / 多选 / 下拉控件才有 */
function conditionValueOptions(field: string) {
  return props.conditionFieldOptions.find(item => item.value === field)?.options ?? []
}

/** 清空节点条件 */
function clearCondition(row: NodeRow) {
  row.conditionField = ''
  row.conditionOperator = ''
  row.conditionValue = ''
}

/** 切换条件字段后运算符与比较值不再适用，一并清空 */
function handleConditionFieldChange(row: NodeRow) {
  row.conditionOperator = ''
  row.conditionValue = ''
}

/** 从多值运算符切回单值时只保留第一个值，避免下拉回显成原始逗号串 */
function handleOperatorChange(row: NodeRow) {
  if (!isMultiValueOperator(row.conditionOperator)) {
    const [first] = readConditionValues(row.conditionValue)
    row.conditionValue = first ?? ''
  }
}

/** 调整节点顺序：上移 / 下移 */
function moveNode(index: number, offset: number) {
  const target = index + offset

  if (target < 0 || target >= nodes.value.length) {
    return
  }

  const list = [
    ...nodes.value,
  ]
  const [current] = list.splice(index, 1)

  list.splice(target, 0, current)
  nodes.value = list
}

/** 下拉展开时刷新候选：用户可能刚在设计器里改了字段 */
function handleConditionFieldVisible(visible: boolean) {
  if (visible) {
    emit('refreshConditionFields')
  }
}
</script>

<template>
  <div class="template-section__header">
    <span class="template-section__hint">按顺序执行；未配置条件的节点始终参与审批</span>
    <el-button type="primary" plain size="small" @click="nodes.push(createNodeRow())">
      添加节点
    </el-button>
  </div>
  <el-table :data="nodes" border size="small">
    <el-table-column label="序号" width="60" align="center">
      <template #default="{ $index }">
        {{ $index + 1 }}
      </template>
    </el-table-column>
    <el-table-column label="节点名称" min-width="140">
      <template #default="{ row }">
        <el-input v-model="row.nodeName" placeholder="如 部门审批" />
      </template>
    </el-table-column>
    <el-table-column label="审批人类型" width="130">
      <template #default="{ row }">
        <el-select v-model="row.approverType" @change="row.approverValues = []">
          <el-option
            v-for="item in APPROVER_TYPE_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </template>
    </el-table-column>
    <el-table-column label="审批人" min-width="180">
      <template #default="{ row }">
        <span v-if="row.approverType === 'SELF_SELECT'" class="node-approver-hint">发起时由申请人选择</span>
        <span v-else-if="row.approverType === 'DEPT_LEADER'" class="node-approver-hint">发起人所在部门负责人</span>
        <el-select v-else v-model="row.approverValues" multiple filterable collapse-tags>
          <el-option
            v-for="item in approverOptions(row.approverType)"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </template>
    </el-table-column>
    <el-table-column label="多人审批" width="100">
      <template #default="{ row }">
        <el-select v-model="row.multiMode">
          <el-option
            v-for="item in ApprovalMultiModeEnum.items"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </template>
    </el-table-column>
    <el-table-column label="允许转交" width="100" align="center">
      <template #default="{ row }">
        <el-switch v-model="row.allowTransfer" />
      </template>
    </el-table-column>
    <el-table-column label="条件" min-width="340">
      <template #default="{ row }">
        <div class="node-condition">
          <el-select
            v-model="row.conditionField"
            placeholder="无条件"
            clearable
            filterable
            class="node-condition__field"
            @visible-change="handleConditionFieldVisible"
            @change="handleConditionFieldChange(row)"
            @clear="clearCondition(row)"
          >
            <el-option
              v-for="item in conditionFieldOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
          <template v-if="row.conditionField">
            <el-select
              v-model="row.conditionOperator"
              placeholder="运算符"
              clearable
              class="node-condition__operator"
              @change="handleOperatorChange(row)"
            >
              <el-option
                v-for="item in ApprovalConditionOperatorEnum.items"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
            <el-select
              v-if="conditionValueOptions(row.conditionField).length > 0 && needsConditionValue(row.conditionOperator)"
              :model-value="isMultiValueOperator(row.conditionOperator) ? readConditionValues(row.conditionValue) : row.conditionValue"
              :multiple="isMultiValueOperator(row.conditionOperator)"
              clearable
              filterable
              placeholder="比较值"
              class="node-condition__value"
              @update:model-value="row.conditionValue = writeConditionValues($event)"
            >
              <el-option
                v-for="item in conditionValueOptions(row.conditionField)"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
            <el-input
              v-else-if="needsConditionValue(row.conditionOperator)"
              v-model="row.conditionValue"
              :type="isNumericOperator(row.conditionOperator) ? 'number' : 'text'"
              :placeholder="isNumericOperator(row.conditionOperator) ? '数字' : '比较值，多值用逗号分隔'"
              class="node-condition__value"
            />
            <el-button link type="danger" size="small" @click="clearCondition(row)">
              清空
            </el-button>
          </template>
        </div>
      </template>
    </el-table-column>
    <el-table-column label="操作" width="150" align="center">
      <template #default="{ $index }">
        <el-button link type="primary" size="small" :disabled="$index === 0" @click="moveNode($index, -1)">
          上移
        </el-button>
        <el-button link type="primary" size="small" :disabled="$index === nodes.length - 1" @click="moveNode($index, 1)">
          下移
        </el-button>
        <el-button link type="danger" size="small" :disabled="nodes.length <= 1" @click="nodes.splice($index, 1)">
          删除
        </el-button>
      </template>
    </el-table-column>
  </el-table>
</template>
