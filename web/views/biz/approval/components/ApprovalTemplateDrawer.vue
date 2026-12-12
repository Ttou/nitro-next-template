<script setup lang="ts">
/**
 * 审批模板编辑抽屉：基本信息 + 周期性发起 + 表单设计 + 审批节点设计。
 *
 * 各分区拆到 `components/template/` 下，父组件只负责打开 / 加载 / 校验 / 保存与未保存提示。
 * 表单规则由 `@form-create/designer` 产出并原样存入 `form_schema`，发起时由
 * form-create 渲染；服务端只读取规则里的 field / title / type / validate 做二次校验。
 */
import type { IApprovalApproverTypeEnum, IApprovalConditionOperatorEnum } from '~shared/enums'
import type { IApprovalFlowGraph, IApprovalFormRule, IApprovalNodeCondition } from '~shared/types'
import type { BasicForm, ConditionFieldOption, NodeRow, PeriodicForm, SelectOption } from './template/approval-template.shared'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ApprovalMultiModeEnum, YesOrNoEnum } from '~shared/enums'
import { flattenApprovalRules, generateId, getLinearApprovalNodes } from '~shared/utils'
import { useDict } from '~web/hooks'
import { createNodeRow, isNumericOperator, needsConditionValue, normalizeCronExpression, readConditionValues, toApprovalNodeCondition } from './template/approval-template.shared'
import ApprovalTemplateBasicPane from './template/ApprovalTemplateBasicPane.vue'
import ApprovalTemplateDesignerPane from './template/ApprovalTemplateDesignerPane.vue'
import ApprovalTemplateFlowPane from './template/ApprovalTemplateFlowPane.vue'
import ApprovalTemplateNodePane from './template/ApprovalTemplateNodePane.vue'
import ApprovalTemplatePeriodicPane from './template/ApprovalTemplatePeriodicPane.vue'
import { buildFlowGraphFromNodes, flowGraphSignature, normalizeFlowGraphToNodes, validateFlowGraph } from './template/flow/flow-graph'

defineOptions({
  name: 'ApprovalTemplateDrawer',
})

const emit = defineEmits<{
  success: []
}>()

const visible = ref(false)
/** 抽屉内的分区标签：基本信息 / 周期性发起 / 表单设计 / 审批节点 */
const activeTab = ref('basic')
const loading = ref(false)
const isEdit = ref(false)
const editId = ref('')
const basicForm = reactive<BasicForm>({
  templateKey: '',
  templateName: '',
  category: '',
  remark: '',
  isAvailable: true,
})
/** 周期性发起：启用后由服务端调度按 cron 自动生成实例 */
const periodic = reactive<PeriodicForm>({
  enabled: false,
  cron: '',
  applicantId: '',
})
/** 抄送人只知会不参与审批，模板级配置，发起时展开 */
const ccUserIds = ref<string[]>([])
const nodes = ref<NodeRow[]>([])
/** 流程图：阶段 A 与节点表双向同步，保存时一起提交 */
const flowGraph = ref<IApprovalFlowGraph>({
  version: 1,
  nodes: [],
  edges: [],
})
const userOptions = ref<SelectOption[]>([])
const roleOptions = ref<SelectOption[]>([])
const optionsLoaded = ref(false)
const flowPaneRef = ref<{ flush: () => IApprovalFlowGraph }>()
/** 打开 / 重置期间不响应标签切换同步，避免旧图覆盖新表单 */
const viewSyncReady = ref(false)
const designerRef = ref<{
  getRules: () => IApprovalFormRule[]
  setRules: (rules: IApprovalFormRule[]) => Promise<void>
}>()

/** 模板分类走字典 approval_category，保留手工输入以兼容历史分类 */
const dict = useDict(['approval_category'])
const categoryOptions = computed<SelectOption[]>(() => (dict.value.get('approval_category') ?? []).map(item => ({
  label: item.dictLabel,
  value: item.dictValue,
})))

/** 条件字段候选：只能引用当前表单里带字段名的组件 */
const conditionFieldOptions = ref<ConditionFieldOption[]>([])

const drawerTitle = computed(() => isEdit.value
  ? '编辑审批模板'
  : '新建审批模板')

function resetForm() {
  Object.assign(basicForm, {
    templateKey: '',
    templateName: '',
    category: '',
    remark: '',
    isAvailable: true,
  })
  Object.assign(periodic, {
    enabled: false,
    cron: '',
    applicantId: '',
  })
  ccUserIds.value = []
  nodes.value = [
    createNodeRow(),
  ]
  flowGraph.value = buildFlowGraphFromNodes(nodes.value)
}

async function loadApproverOptions() {
  if (optionsLoaded.value) {
    return
  }

  const [users, roles] = await Promise.all([
    Apis.SystemUser.findPage({
      data: { page: 1, pageSize: 1000 },
    }),
    Apis.SystemRole.findPage({
      data: { page: 1, pageSize: 1000 },
    }),
  ])

  userOptions.value = users.data.map(item => ({ label: item.nickName, value: item.id }))
  roleOptions.value = roles.data.map(item => ({ label: item.roleName, value: item.id }))
  optionsLoaded.value = true
}

/** 设计器在抽屉内容挂载后才可写，等一拍再 setRule，最多重试 1 秒 */
async function applyRules(rules: IApprovalFormRule[]) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await nextTick()

    if (designerRef.value?.setRules) {
      await designerRef.value.setRules(rules)
      return
    }

    await new Promise(resolve => setTimeout(resolve, 100))
  }
}

function readDesignerRules(): IApprovalFormRule[] {
  return designerRef.value?.getRules() ?? []
}

function refreshConditionFields() {
  conditionFieldOptions.value = flattenApprovalRules(readDesignerRules()).map(rule => ({
    label: rule.title ?? rule.field!,
    value: rule.field!,
    options: (rule.options ?? []).map(option => ({
      label: option.label,
      value: String(option.value),
    })),
  }))
}

/** 当前字段的可选值：单选 / 多选 / 下拉控件才有 */
function conditionValueOptions(field: string) {
  return conditionFieldOptions.value.find(item => item.value === field)?.options ?? []
}

async function loadDetail(templateId: string) {
  try {
    loading.value = true

    const detail = await Apis.ApprovalTemplate.findDetail({
      pathParams: { id: templateId },
    })

    Object.assign(basicForm, {
      templateKey: detail.templateKey,
      templateName: detail.templateName,
      category: detail.category,
      remark: detail.remark ?? '',
      isAvailable: detail.isAvailable === YesOrNoEnum.YES,
    })
    Object.assign(periodic, {
      enabled: detail.periodicEnabled === YesOrNoEnum.YES,
      cron: normalizeCronExpression(detail.periodicCron ?? ''),
      applicantId: detail.periodicApplicantId ?? '',
    })
    ccUserIds.value = detail.ccUserIds ?? []
    nodes.value = detail.nodes.map((node) => {
      // 生成的接口类型把 json 列标成 object，这里按存储结构收窄
      const condition = node.condition as IApprovalNodeCondition | null

      return {
        flowId: generateId(),
        nodeName: node.nodeName,
        approverType: node.approverType === 'ROLE'
          ? 'ROLE'
          : node.approverType === 'SELF_SELECT'
            ? 'SELF_SELECT'
            : node.approverType === 'DEPT_LEADER'
              ? 'DEPT_LEADER'
              : 'USER',
        approverValues: [...node.approverValues],
        multiMode: node.multiMode === 'ALL'
          ? ApprovalMultiModeEnum.ALL
          : ApprovalMultiModeEnum.ANY,
        allowTransfer: node.allowTransfer === YesOrNoEnum.YES,
        conditionField: condition?.field ?? '',
        conditionOperator: (condition?.operator ?? '') as IApprovalConditionOperatorEnum | '',
        conditionValue: Array.isArray(condition?.value)
          ? condition.value.join(',')
          : condition?.value ?? '',
      }
    })

    // 历史模板没有 flow_graph 时按节点表生成线性图；有图时按拓扑顺序对齐节点 ID
    const storedGraph = detail.flowGraph as unknown as IApprovalFlowGraph | null
    const orderedGraphNodes = storedGraph
      ? getLinearApprovalNodes(storedGraph)
      : []

    if (storedGraph && orderedGraphNodes.length === nodes.value.length) {
      nodes.value = nodes.value.map((row, index) => ({
        ...row,
        flowId: orderedGraphNodes[index]!.id,
      }))
      flowGraph.value = storedGraph
    }
    else {
      if (storedGraph) {
        nodes.value = nodes.value.map((row, index) => ({
          ...row,
          flowId: orderedGraphNodes[index]?.id ?? row.flowId,
        }))
      }

      flowGraph.value = buildFlowGraphFromNodes(nodes.value, storedGraph)
    }

    await applyRules((detail.formSchema ?? []) as unknown as IApprovalFormRule[])
    refreshConditionFields()
    markInitial()
  }
  catch {
    visible.value = false
  }
  finally {
    loading.value = false
  }
}

/** 打开抽屉：传 id 为编辑，否则新建 */
async function open(templateId?: string) {
  viewSyncReady.value = false
  visible.value = true
  activeTab.value = 'basic'
  isEdit.value = Boolean(templateId)
  editId.value = templateId ?? ''
  resetForm()
  // 新建时先清空设计器，避免残留上一次的规则
  await applyRules([])
  refreshConditionFields()
  await loadApproverOptions()

  if (templateId) {
    await loadDetail(templateId)
  }
  else {
    markInitial()
  }

  viewSyncReady.value = true
}

/** 标签切换时同步节点表与流程图：同一时间只编辑一个视图 */
watch(activeTab, (next, prev) => {
  if (!viewSyncReady.value) {
    return
  }

  if (next === 'flow') {
    if (prev === 'nodes') {
      flowGraph.value = buildFlowGraphFromNodes(nodes.value, flowGraph.value)
    }

    refreshConditionFields()

    return
  }

  if (prev === 'flow') {
    const graph = flowPaneRef.value?.flush() ?? flowGraph.value

    flowGraph.value = graph
    nodes.value = normalizeFlowGraphToNodes(graph, nodes.value)
  }
})

/** 当前编辑内容的指纹：关闭前据此判断是否有未保存修改 */
const initialSignature = ref('')

function currentSignature() {
  return JSON.stringify({
    basicForm,
    periodic,
    ccUserIds: ccUserIds.value,
    nodes: nodes.value,
    flowGraph: flowGraphSignature(flowGraph.value),
    formSchema: readDesignerRules(),
  })
}

function markInitial() {
  initialSignature.value = currentSignature()
}

function hasUnsavedChanges() {
  return initialSignature.value !== currentSignature()
}

/** 用户主动关闭（取消 / 右上角 / ESC）时确认，程序化保存成功关闭不触发 */
function handleBeforeClose(done: () => void) {
  if (!hasUnsavedChanges()) {
    done()
    return
  }

  // 确认键是「继续编辑」：默认焦点与回车都落在安全操作上，误触不会丢修改
  ElMessageBox.confirm('当前修改尚未保存，确定关闭吗？', '提示', {
    type: 'warning',
    confirmButtonText: '继续编辑',
    cancelButtonText: '放弃修改',
  })
    .catch((action) => {
      if (action === 'cancel') {
        done()
      }
    })
}

async function handleCancel() {
  if (!hasUnsavedChanges()) {
    visible.value = false
    return
  }

  try {
    await ElMessageBox.confirm('当前修改尚未保存，确定关闭吗？', '提示', {
      type: 'warning',
      confirmButtonText: '继续编辑',
      cancelButtonText: '放弃修改',
    })
  }
  catch (action) {
    if (action === 'cancel') {
      visible.value = false
    }
  }
}

function validateForm(): string | null {
  if (!basicForm.templateKey.trim()) {
    return '请填写模板标识'
  }

  if (!basicForm.templateName.trim()) {
    return '请填写模板名称'
  }

  if (!basicForm.category.trim()) {
    return '请填写分类'
  }

  const fields = flattenApprovalRules(readDesignerRules())

  if (fields.length === 0) {
    return '请在表单设计器中至少拖入一个带字段名的组件'
  }

  const duplicated = fields.find((field, index) => fields.findIndex(item => item.field === field.field) !== index)

  if (duplicated) {
    return `表单字段「${duplicated.field}」重复，请修改字段名`
  }

  if (nodes.value.length === 0) {
    return '请至少添加一个审批节点'
  }

  if (periodic.enabled) {
    if (!periodic.cron.trim()) {
      return '启用周期性发起时必须填写 cron 表达式'
    }

    if (!periodic.applicantId) {
      return '启用周期性发起时必须选择发起人'
    }

    if (nodes.value.some(node => node.approverType === 'SELF_SELECT')) {
      return '含「发起人自选」节点的模板不支持周期性发起'
    }
  }

  const nodeNames = new Set<string>()

  for (const node of nodes.value) {
    const nodeName = node.nodeName.trim()

    if (!nodeName) {
      return '节点名称不能为空'
    }

    if (nodeNames.has(nodeName)) {
      return `节点名称「${nodeName}」重复，请修改后再保存`
    }

    nodeNames.add(nodeName)

    if (node.approverType !== 'SELF_SELECT' && node.approverType !== 'DEPT_LEADER' && node.approverValues.length === 0) {
      return `节点「${nodeName}」需要选择审批人`
    }

    if (!node.conditionField && node.conditionOperator) {
      return `节点「${nodeName}」已选择条件运算符，请先选择条件字段`
    }

    if (node.conditionField && !node.conditionOperator) {
      return `节点「${nodeName}」已选择条件字段，请选择条件运算符`
    }

    if (node.conditionField && !fields.some(field => field.field === node.conditionField)) {
      return `节点「${nodeName}」的条件字段不在表单中，请重新选择`
    }

    if (needsConditionValue(node.conditionOperator) && !node.conditionValue.trim()) {
      return `节点「${nodeName}」需要填写条件比较值`
    }

    if (isNumericOperator(node.conditionOperator) && Number.isNaN(Number(node.conditionValue.trim()))) {
      return `节点「${nodeName}」的条件比较值必须是数字`
    }

    const valueOptions = conditionValueOptions(node.conditionField)

    if (needsConditionValue(node.conditionOperator)
      && valueOptions.length > 0
      && readConditionValues(node.conditionValue).some(value => !valueOptions.some(option => option.value === value))) {
      return `节点「${nodeName}」的条件比较值不在表单选项内`
    }
  }

  return null
}

function buildPayload() {
  const payloadNodes = nodes.value.map((node, index) => ({
    nodeOrder: index + 1,
    nodeName: node.nodeName.trim(),
    approverType: node.approverType as IApprovalApproverTypeEnum,
    approverValues: node.approverValues,
    multiMode: node.multiMode,
    allowTransfer: node.allowTransfer,
    condition: toApprovalNodeCondition(node) ?? undefined,
  }))

  return {
    templateKey: basicForm.templateKey.trim(),
    templateName: basicForm.templateName.trim(),
    category: basicForm.category.trim(),
    remark: basicForm.remark.trim() || undefined,
    isAvailable: basicForm.isAvailable,
    periodicEnabled: periodic.enabled,
    periodicCron: periodic.enabled
      ? periodic.cron.trim()
      : undefined,
    periodicApplicantId: periodic.enabled
      ? periodic.applicantId
      : undefined,
    ccUserIds: ccUserIds.value,
    formSchema: readDesignerRules(),
    flowGraph: flowGraph.value,
    nodes: payloadNodes,
  }
}

/** 保存前把当前编辑视图同步到另一份数据，保证图与节点表一致 */
function syncViewsBeforeSave() {
  if (activeTab.value === 'flow') {
    const graph = flowPaneRef.value?.flush() ?? flowGraph.value

    flowGraph.value = graph
    nodes.value = normalizeFlowGraphToNodes(graph, nodes.value)

    return
  }

  flowGraph.value = buildFlowGraphFromNodes(nodes.value, flowGraph.value)
}

async function confirm() {
  syncViewsBeforeSave()

  const error = validateForm()

  if (error) {
    ElMessage.warning(error)
    return
  }

  // 节点表校验通过后再校验图结构：连线、可达性与条件字段
  const formFields = new Set(flattenApprovalRules(readDesignerRules())
    .map(rule => rule.field)
    .filter((field): field is string => Boolean(field)))
  const graphError = validateFlowGraph(flowGraph.value, formFields)

  if (graphError) {
    ElMessage.warning(graphError)
    return
  }

  try {
    loading.value = true

    const payload = buildPayload()

    if (isEdit.value) {
      await Apis.ApprovalTemplate.update({
        data: { ...payload, id: editId.value },
      })
    }
    else {
      await Apis.ApprovalTemplate.create({
        data: payload,
      })
    }

    visible.value = false
    ElNotification.success({
      title: '通知',
      message: isEdit.value
        ? '编辑成功'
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
  <el-drawer
    v-model="visible"
    :title="drawerTitle"
    size="1200px"
    destroy-on-close
    :close-on-click-modal="false"
    :before-close="handleBeforeClose"
  >
    <div v-loading="loading" class="template-drawer">
      <el-tabs v-model="activeTab" class="template-tabs" type="border-card">
        <el-tab-pane label="基本信息" name="basic">
          <ApprovalTemplateBasicPane
            v-model:cc-user-ids="ccUserIds"
            :basic-form="basicForm"
            :is-edit="isEdit"
            :category-options="categoryOptions"
            :user-options="userOptions"
          />
        </el-tab-pane>

        <el-tab-pane label="周期性发起" name="periodic">
          <ApprovalTemplatePeriodicPane :periodic="periodic" :user-options="userOptions" />
        </el-tab-pane>

        <el-tab-pane label="表单设计" name="designer">
          <ApprovalTemplateDesignerPane ref="designerRef" />
        </el-tab-pane>

        <el-tab-pane label="审批节点" name="nodes">
          <ApprovalTemplateNodePane
            v-model:nodes="nodes"
            :user-options="userOptions"
            :role-options="roleOptions"
            :condition-field-options="conditionFieldOptions"
            @refresh-condition-fields="refreshConditionFields"
          />
        </el-tab-pane>

        <el-tab-pane label="流程设计" name="flow" lazy>
          <ApprovalTemplateFlowPane
            ref="flowPaneRef"
            v-model:flow-graph="flowGraph"
            :user-options="userOptions"
            :role-options="roleOptions"
            :condition-field-options="conditionFieldOptions"
          />
        </el-tab-pane>
      </el-tabs>
    </div>
    <template #footer>
      <el-button @click="handleCancel">
        取消
      </el-button>
      <el-button type="primary" :loading="loading" @click="confirm">
        保存
      </el-button>
    </template>
  </el-drawer>
</template>

<style src="./template/approval-template.css"></style>

<style scoped>
.template-drawer {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.template-tabs :deep(.el-tabs__content) {
  padding-top: 4px;
}
</style>
