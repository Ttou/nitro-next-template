<script setup lang="ts">
/**
 * 审批模板编辑抽屉：基本信息 + 周期性发起 + 表单设计（form-create 设计器）+ 审批节点设计。
 *
 * 表单规则由 `@form-create/designer` 产出并原样存入 `form_schema`，发起时由
 * form-create 渲染；服务端只读取规则里的 field / title / type / validate 做二次校验。
 * 节点审批人支持指定用户 / 指定角色 / 发起人自选 / 部门主管，后两者在提交时解析。
 */
import type { Component } from 'vue'
import type { IApprovalApproverTypeEnum, IApprovalConditionOperatorEnum, IApprovalMultiModeEnum } from '~shared/enums'
import type { IApprovalFormRule, IApprovalNodeCondition } from '~shared/types'
import { CronElementPlus } from '@vue-js-cron/element-plus'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { computed, getCurrentInstance, markRaw, nextTick, reactive, ref, shallowRef } from 'vue'
import { ApprovalApproverTypeEnum, ApprovalConditionOperatorEnum, ApprovalMultiModeEnum, YesOrNoEnum } from '~shared/enums'
import { flattenApprovalRules } from '~shared/utils'
import '@vue-js-cron/element-plus/dist/element-plus.css'

defineOptions({
  name: 'ApprovalTemplateDrawer',
})

const emit = defineEmits<{
  success: []
}>()

interface NodeRow {
  nodeName: string
  approverType: 'USER' | 'ROLE' | 'SELF_SELECT' | 'DEPT_LEADER'
  approverValues: string[]
  multiMode: IApprovalMultiModeEnum
  /** 条件字段，与运算符同时为空表示无条件 */
  conditionField: string
  conditionOperator: IApprovalConditionOperatorEnum | ''
  /** 比较值：in / notIn 用逗号分隔多个值 */
  conditionValue: string
}

/** 条件字段候选：附选项，带选项的字段用下拉选择比较值 */
interface ConditionFieldOption {
  label: string
  value: string
  options: { label: string, value: string }[]
}

/** 需要填写比较值的运算符：为空 / 不为空不需要 */
function needsConditionValue(operator: IApprovalConditionOperatorEnum | '') {
  return Boolean(operator)
    && operator !== ApprovalConditionOperatorEnum.EMPTY
    && operator !== ApprovalConditionOperatorEnum.NOT_EMPTY
}

/** 数值运算符：比较值必须是数字 */
function isNumericOperator(operator: IApprovalConditionOperatorEnum | '') {
  return operator === ApprovalConditionOperatorEnum.GT
    || operator === ApprovalConditionOperatorEnum.GTE
    || operator === ApprovalConditionOperatorEnum.LT
    || operator === ApprovalConditionOperatorEnum.LTE
}

/** 多值运算符：属于 / 不属于需要选择多个值 */
function isMultiValueOperator(operator: IApprovalConditionOperatorEnum | '') {
  return operator === ApprovalConditionOperatorEnum.IN
    || operator === ApprovalConditionOperatorEnum.NOT_IN
}

/** 比较值字符串拆成数组，兼容中英文逗号 */
function readConditionValues(value: string) {
  return value
    ? value.split(/[,，]/).map(item => item.trim()).filter(Boolean)
    : []
}

/** 选择结果写回字符串，与手工输入的存储格式保持一致 */
function writeConditionValues(value: unknown) {
  return (Array.isArray(value)
    ? value
    : [value])
    .filter(item => item !== undefined && item !== null && item !== '')
    .map(item => String(item))
    .join(',')
}

/** 界面上可选的审批人类型：自选与部门主管都在提交时解析，其余由模板指定 */
const APPROVER_TYPE_OPTIONS = ApprovalApproverTypeEnum.items

/** cron 编辑器需要可解析的初始值：默认每天 03:00，与定时任务内置默认保持一致 */
const DEFAULT_CRON_EXPRESSION = '0 0 3 * * *'

/** 兼容历史 5 段 cron：编辑器按 6 段（含秒）解析，补一个秒位 */
function normalizeCronExpression(value: string) {
  const expression = value.trim()
  const segments = expression.split(/\s+/)

  return segments.length === 5
    ? `0 ${expression}`
    : expression
}

const visible = ref(false)
/** 抽屉内的分区标签：基本信息 / 周期性发起 / 表单设计 / 审批节点 */
const activeTab = ref('basic')
const loading = ref(false)
const isEdit = ref(false)
const editId = ref('')
const basicForm = reactive({
  templateKey: '',
  templateName: '',
  category: '',
  remark: '',
  isAvailable: true,
})
/** 周期性发起：启用后由服务端调度按 cron 自动生成实例 */
const periodic = reactive({
  enabled: false,
  cron: '',
  applicantId: '',
})
/** 抄送人只知会不参与审批，模板级配置，发起时展开 */
const ccUserIds = ref<string[]>([])
const nodes = ref<NodeRow[]>([])
const userOptions = ref<{ label: string, value: string }[]>([])
const roleOptions = ref<{ label: string, value: string }[]>([])
const optionsLoaded = ref(false)
const designerRef = ref<{ setRule: (rule: IApprovalFormRule[]) => void, getJson: () => string }>()

const drawerTitle = computed(() => isEdit.value
  ? '编辑审批模板'
  : '新建审批模板')

/**
 * 设计器体积较大（1.6MB），首次打开抽屉时再动态加载，不进主包。
 * 包的默认导出本身就是 FcDesigner 组件对象（自带 render），这里直接按组件渲染，
 * 不再依赖 `app.use` 注册的全局组件名，避免首次打开时 `<fc-designer>` 解析失败。
 * `app.use` 仍要调用一次：设计器内部组件之间靠全局注册互相解析。
 */
const app = getCurrentInstance()?.appContext.app
const designerComp = shallowRef<Component>()

async function ensureDesigner() {
  if (!designerComp.value) {
    const mod = await import('@form-create/designer')

    app?.use(mod.default)
    designerComp.value = markRaw(mod.default as unknown as Component)
  }
}

function createNodeRow(): NodeRow {
  return {
    nodeName: '',
    approverType: 'USER',
    approverValues: [],
    multiMode: ApprovalMultiModeEnum.ANY,
    conditionField: '',
    conditionOperator: '',
    conditionValue: '',
  }
}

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
}

/** 审批人候选：按节点类型切换用户 / 角色 */
function approverOptions(type: string) {
  return type === 'ROLE'
    ? roleOptions.value
    : userOptions.value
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

    if (designerRef.value?.setRule) {
      designerRef.value.setRule(rules)
      return
    }

    await new Promise(resolve => setTimeout(resolve, 100))
  }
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
        conditionField: condition?.field ?? '',
        conditionOperator: (condition?.operator ?? '') as IApprovalConditionOperatorEnum | '',
        conditionValue: Array.isArray(condition?.value)
          ? condition.value.join(',')
          : condition?.value ?? '',
      }
    })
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
  await ensureDesigner()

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
}

/** 当前编辑内容的指纹：关闭前据此判断是否有未保存修改 */
const initialSignature = ref('')

function currentSignature() {
  return JSON.stringify({
    basicForm,
    periodic,
    ccUserIds: ccUserIds.value,
    nodes: nodes.value,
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

/** 读取设计器当前规则：用 JSON 字符串转一次，去掉函数等不可序列化内容 */
function readDesignerRules(): IApprovalFormRule[] {
  const json = designerRef.value?.getJson()

  return json
    ? JSON.parse(json) as IApprovalFormRule[]
    : []
}

/** 条件字段候选：只能引用当前表单里带字段名的组件 */
const conditionFieldOptions = ref<ConditionFieldOption[]>([])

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
function onConditionFieldVisibleChange(visible: boolean) {
  if (visible) {
    refreshConditionFields()
  }
}

/** 开启周期性发起时补默认 cron，避免编辑器拿到空值无法解析 */
function handlePeriodicToggle(enabled: boolean) {
  if (enabled && !periodic.cron.trim()) {
    periodic.cron = DEFAULT_CRON_EXPRESSION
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
    condition: node.conditionField && node.conditionOperator
      ? {
          field: node.conditionField,
          operator: node.conditionOperator,
          ...(needsConditionValue(node.conditionOperator)
            ? {
                value: node.conditionOperator === ApprovalConditionOperatorEnum.IN
                  || node.conditionOperator === ApprovalConditionOperatorEnum.NOT_IN
                  ? node.conditionValue.split(/[,，]/).map(item => item.trim()).filter(Boolean)
                  : node.conditionValue.trim(),
              }
            : {}),
        }
      : undefined,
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
    nodes: payloadNodes,
  }
}

async function confirm() {
  const error = validateForm()

  if (error) {
    ElMessage.warning(error)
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
                  <el-input v-model="basicForm.category" placeholder="如 hr" />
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
        </el-tab-pane>

        <el-tab-pane label="周期性发起" name="periodic">
          <div class="template-section__header">
            <span class="template-section__hint">关闭时不会自动发起；启用后按 cron 生成表单值为空的审批单</span>
            <el-switch v-model="periodic.enabled" @change="handlePeriodicToggle" />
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
              按 Asia/Shanghai 时区解析 cron；自动生成的表单值为空，含「发起人自选」节点的模板不支持
            </div>
          </el-form>
        </el-tab-pane>

        <el-tab-pane label="表单设计" name="designer">
          <div class="template-section__hint template-pane__hint">
            从左侧拖入组件，右侧配置标题与校验；字段名（field）即提交的键，上传附件统一存为私有文件
          </div>
          <component
            :is="designerComp"
            v-if="designerComp"
            ref="designerRef"
            height="600px"
          />
          <div v-else class="template-section__hint">
            设计器加载中…
          </div>
        </el-tab-pane>

        <el-tab-pane label="审批节点" name="nodes">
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
            <el-table-column label="条件" min-width="340">
              <template #default="{ row }">
                <div class="node-condition">
                  <el-select
                    v-model="row.conditionField"
                    placeholder="无条件"
                    clearable
                    filterable
                    class="node-condition__field"
                    @visible-change="onConditionFieldVisibleChange"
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

<style scoped>
.template-drawer {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.template-section__header {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;

  margin-bottom: 12px;
}

.template-section__title-group {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: baseline;
}

.template-section__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.template-section__hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.template-pane__hint {
  margin-bottom: 12px;
}

.template-tabs :deep(.el-tabs__content) {
  padding-top: 4px;
}

.node-condition {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.node-approver-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.node-condition__field {
  flex: 1 1 110px;
  min-width: 100px;
}

.node-condition__operator {
  flex: none;
  width: 100px;
}

.node-condition__value {
  flex: 1 1 140px;
  min-width: 120px;
}
</style>
