<script setup lang="ts">
/**
 * 审批模板编辑抽屉：基本信息 + 表单设计（form-create 设计器）+ 审批节点设计。
 *
 * 表单规则由 `@form-create/designer` 产出并原样存入 `form_schema`，发起时由
 * form-create 渲染；服务端只读取规则里的 field / title / type / validate 做二次校验。
 * 节点只支持「指定用户 / 指定角色」两种审批人（后端当前也只放开这两种）。
 */
import type { Component } from 'vue'
import type { IApprovalApproverTypeEnum, IApprovalConditionOperatorEnum, IApprovalMultiModeEnum } from '~shared/enums'
import type { IApprovalFormRule, IApprovalNodeCondition } from '~shared/types'
import { ElMessage, ElNotification } from 'element-plus'
import { computed, getCurrentInstance, markRaw, nextTick, reactive, ref, shallowRef } from 'vue'
import { ApprovalApproverTypeEnum, ApprovalConditionOperatorEnum, ApprovalMultiModeEnum, YesOrNoEnum } from '~shared/enums'
import { flattenApprovalRules } from '~shared/utils'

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

/** 界面上可选的审批人类型：自选与部门主管都在提交时解析，其余由模板指定 */
const APPROVER_TYPE_OPTIONS = ApprovalApproverTypeEnum.items

const visible = ref(false)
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
      cron: detail.periodicCron ?? '',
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
}

/** 读取设计器当前规则：用 JSON 字符串转一次，去掉函数等不可序列化内容 */
function readDesignerRules(): IApprovalFormRule[] {
  const json = designerRef.value?.getJson()

  return json
    ? JSON.parse(json) as IApprovalFormRule[]
    : []
}

/** 条件字段候选：只能引用当前表单里带字段名的组件 */
const conditionFieldOptions = ref<{ label: string, value: string }[]>([])

function refreshConditionFields() {
  conditionFieldOptions.value = flattenApprovalRules(readDesignerRules()).map(rule => ({
    label: rule.title ?? rule.field!,
    value: rule.field!,
  }))
}

/** 下拉展开时刷新候选：用户可能刚在设计器里改了字段 */
function onConditionFieldVisibleChange(visible: boolean) {
  if (visible) {
    refreshConditionFields()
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

  for (const node of nodes.value) {
    if (!node.nodeName.trim()) {
      return '节点名称不能为空'
    }

    if (node.approverType !== 'SELF_SELECT' && node.approverType !== 'DEPT_LEADER' && node.approverValues.length === 0) {
      return `节点「${node.nodeName}」需要选择审批人`
    }

    if (!node.conditionField && node.conditionOperator) {
      return `节点「${node.nodeName}」已选择条件运算符，请先选择条件字段`
    }

    if (node.conditionField && !node.conditionOperator) {
      return `节点「${node.nodeName}」已选择条件字段，请选择条件运算符`
    }

    if (node.conditionField && !fields.some(field => field.field === node.conditionField)) {
      return `节点「${node.nodeName}」的条件字段不在表单中，请重新选择`
    }

    if (needsConditionValue(node.conditionOperator) && !node.conditionValue.trim()) {
      return `节点「${node.nodeName}」需要填写条件比较值`
    }

    if (isNumericOperator(node.conditionOperator) && Number.isNaN(Number(node.conditionValue.trim()))) {
      return `节点「${node.nodeName}」的条件比较值必须是数字`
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
  <el-drawer v-model="visible" :title="drawerTitle" size="1200px" destroy-on-close :close-on-click-modal="false">
    <div v-loading="loading">
      <el-form :model="basicForm" label-width="100px">
        <el-form-item label="模板标识" required>
          <el-input v-model="basicForm.templateKey" :disabled="isEdit" placeholder="如 leave，创建后不可修改" />
        </el-form-item>
        <el-form-item label="模板名称" required>
          <el-input v-model="basicForm.templateName" placeholder="如 请假申请" />
        </el-form-item>
        <el-form-item label="分类" required>
          <el-input v-model="basicForm.category" placeholder="如 hr" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="basicForm.remark" type="textarea" :rows="2" maxlength="255" show-word-limit />
        </el-form-item>
        <el-form-item label="抄送人">
          <el-select v-model="ccUserIds" multiple filterable collapse-tags placeholder="发起后知会这些用户，不参与审批">
            <el-option
              v-for="item in userOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="是否启用">
          <el-switch v-model="basicForm.isAvailable" />
        </el-form-item>
        <el-form-item label="周期性发起">
          <el-switch v-model="periodic.enabled" />
        </el-form-item>
        <template v-if="periodic.enabled">
          <el-form-item label="cron 表达式" required>
            <el-input v-model="periodic.cron" placeholder="如 0 9 * * MON（每周一 09:00）" />
          </el-form-item>
          <el-form-item label="发起人" required>
            <el-select v-model="periodic.applicantId" filterable placeholder="自动生成申请单的申请人">
              <el-option
                v-for="item in userOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="说明">
            <span class="template-section__hint">按 Asia/Shanghai 时区解析 cron；自动生成的表单值为空，含「发起人自选」节点的模板不支持</span>
          </el-form-item>
        </template>
      </el-form>

      <div class="template-section">
        <div class="template-section__header">
          <span class="template-section__title">表单设计</span>
          <span class="template-section__hint">从左侧拖入组件，右侧配置标题与校验；字段名（field）即提交的键，上传附件统一存为私有文件</span>
        </div>
        <component
          :is="designerComp"
          v-if="designerComp"
          ref="designerRef"
          height="620px"
        />
        <div v-else class="template-section__hint">
          设计器加载中…
        </div>
      </div>

      <div class="template-section">
        <div class="template-section__header">
          <span class="template-section__title">审批节点</span>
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
          <el-table-column label="审批人" min-width="200">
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
          <el-table-column label="多人审批" width="110">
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
          <el-table-column label="条件" min-width="320">
            <template #default="{ row }">
              <div class="node-condition">
                <el-select
                  v-model="row.conditionField"
                  placeholder="无条件"
                  clearable
                  filterable
                  class="node-condition__field"
                  @visible-change="onConditionFieldVisibleChange"
                  @clear="row.conditionOperator = ''; row.conditionValue = ''"
                >
                  <el-option
                    v-for="item in conditionFieldOptions"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
                <el-select
                  v-model="row.conditionOperator"
                  placeholder="运算符"
                  clearable
                  :disabled="!row.conditionField"
                  class="node-condition__operator"
                >
                  <el-option
                    v-for="item in ApprovalConditionOperatorEnum.items"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
                <el-input
                  v-if="needsConditionValue(row.conditionOperator)"
                  v-model="row.conditionValue"
                  placeholder="比较值，多值用逗号分隔"
                  class="node-condition__value"
                />
              </div>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="70" align="center">
            <template #default="{ $index }">
              <el-button link type="danger" :disabled="nodes.length <= 1" @click="nodes.splice($index, 1)">
                删除
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>
    <template #footer>
      <el-button @click="visible = false">
        取消
      </el-button>
      <el-button type="primary" :loading="loading" @click="confirm">
        保存
      </el-button>
    </template>
  </el-drawer>
</template>

<style scoped>
.template-section {
  margin-top: 20px;
}

.template-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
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

.node-condition {
  display: flex;
  gap: 6px;
}

.node-approver-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.node-condition__field {
  flex: 1;
}

.node-condition__operator {
  flex: none;
  width: 110px;
}

.node-condition__value {
  flex: 1;
}
</style>
