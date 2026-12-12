<script setup lang="ts">
/**
 * 待我审批：分页展示当前用户的待办任务，支持查看详情、同意、驳回、转交与加签。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import type { ApprovalTaskItemDto } from '~web/apis/globals'
import dayjs from 'dayjs'
import { ElMessage, ElMessageBox, ElTag } from 'element-plus'
import { computed, h, onMounted, ref, unref, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import { PermissionEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'
import { ApprovalActionDialog, ApprovalAddSignerDialog, ApprovalDetailDrawer, ApprovalReassignDialog, ApprovalTransferDialog } from '../components'
import { normalizeApprovalListQuery } from '../query'
import { formatTime, renderTaskStatus } from '../utils'

const route = useRoute()
const pageInstance = usePageInstance()
const detailDrawerRef = useTemplateRef<{ open: (id: string) => void }>('detailDrawerRef')
const actionDialogRef = useTemplateRef<{
  open: (target: { taskId: string, nodeName: string }, action?: 'approve' | 'reject') => void
}>('actionDialogRef')
const transferDialogRef = useTemplateRef<{
  open: (target: { taskId: string, nodeName: string }) => void
}>('transferDialogRef')
const addSignerDialogRef = useTemplateRef<{
  open: (target: { taskId: string, nodeName: string }) => void
}>('addSignerDialogRef')
const reassignDialogRef = useTemplateRef<{
  open: (target: { taskId: string, nodeName: string, approverName: string }) => void
}>('reassignDialogRef')

/** 管理员可切换到全部待办视图，处理停用账号等异常待办 */
const scope = ref<'mine' | 'all'>('mine')
const onlyUnavailable = ref(false)
const canReassign = computed(() => hasPermission(PermissionEnum.APPROVAL_TASK_REASSIGN))
const canBatchApprove = computed(() => hasPermission(PermissionEnum.APPROVAL_TASK_APPROVE))
/** 批量同意选中的待办，刷新后自动清空 */
const selectedTasks = ref<ApprovalTaskItemDto[]>([])

/** 待办已等待时长：超过 24 小时标红提示，方便优先处理 */
function waitedText(value: unknown) {
  if (!value) {
    return '-'
  }

  const hours = dayjs().diff(dayjs(String(value)), 'hour')

  return hours < 1
    ? '1 小时内'
    : `已等待 ${hours} 小时`
}

const columns = computed<PlusColumn[]>(() => [
  {
    label: '标题',
    prop: 'title',
    tableColumnProps: {
      align: 'center',
      minWidth: 200,
      showOverflowTooltip: true,
    },
  },
  {
    label: '审批节点',
    prop: 'taskNodeName',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  ...(scope.value === 'all'
    ? [
        {
          label: '审批人',
          prop: 'approverName',
          hideInSearch: true,
          tableColumnProps: {
            align: 'center',
            width: 140,
          },
        },
        {
          label: '审批人状态',
          prop: 'approverAvailable',
          hideInSearch: true,
          tableColumnProps: {
            align: 'center',
            width: 110,
          },
          render: (value: unknown) => h(ElTag, {
            type: value ? 'success' : 'danger',
          }, () => value ? '可用' : '不可用'),
        },
      ]
    : []),
  ...(scope.value === 'all'
    ? [
        {
          label: '待办生成时间',
          prop: 'taskCreatedAt',
          hideInSearch: true,
          tableColumnProps: {
            align: 'center',
            width: 170,
          },
          render: (value: unknown) => formatTime(value
            ? String(value)
            : null),
        },
      ]
    : [
        {
          label: '委托来源',
          prop: 'taskOriginApproverName',
          hideInSearch: true,
          tableColumnProps: {
            align: 'center',
            width: 140,
          },
          render: (value: unknown) => value
            ? `受 ${String(value)} 委托`
            : '-',
        },
        {
          label: '状态',
          prop: 'taskStatus',
          hideInSearch: true,
          tableColumnProps: {
            align: 'center',
          },
          render: (value: unknown) => renderTaskStatus(String(value)),
        },
        {
          label: '等待时长',
          prop: 'taskCreatedAt',
          hideInSearch: true,
          tableColumnProps: {
            align: 'center',
            width: 130,
          },
          render: (value: unknown) => {
            const hours = value
              ? dayjs().diff(dayjs(String(value)), 'hour')
              : 0

            return h(ElTag, {
              type: hours >= 24
                ? 'danger'
                : 'info',
            }, () => waitedText(value))
          },
        },
      ]),
  {
    label: '提交时间',
    prop: 'submittedAt',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
      width: 170,
    },
    render: value => formatTime(String(value)),
  },
  ...(scope.value === 'all'
    ? []
    : [
        {
          label: '申请时间',
          prop: 'createdAt',
          valueType: 'date-picker',
          fieldProps: {
            type: 'datetimerange',
          },
          hideInForm: true,
          tableColumnProps: {
            align: 'center',
            width: 170,
          },
          render: (value: unknown) => formatTime(String(value)),
        },
      ]),
])

const pageProps = computed<PlusPageProps>(() => {
  return {
    columns: unref(columns),
    search: {
      showNumber: 3,
    },
    defaultPageInfo: {
      page: 1,
      pageSize: 20,
    },
    table: {
      adaptive: true,
      hasIndexColumn: true,
      // 只有「我的待办」支持批量同意
      isSelection: scope.value === 'mine',
      selectionTableColumnProps: {
        align: 'center',
        width: 48,
      },
      onSelectionChange: (rows: ApprovalTaskItemDto[]) => {
        selectedTasks.value = rows
      },
      indexTableColumnProps: {
        label: '序号',
      },
      actionBar: {
        // 详情 / 同意 / 驳回 / 转交 四个按钮全部平铺，默认只展示 3 个会折叠成「更多」
        showNumber: scope.value === 'all'
          ? 1
          : 4,
        width: scope.value === 'all'
          ? 120
          : 250,
        actionBarTableColumnProps: {
          align: 'center',
        },
        buttons: scope.value === 'all'
          ? [
              {
                text: '改派',
                code: 'reassign',
                show: canReassign.value,
                props: { type: 'warning' },
                onClick({ row }) {
                  reassignDialogRef.value?.open({
                    taskId: row.taskId,
                    nodeName: row.taskNodeName,
                    approverName: row.approverName ?? row.approverId,
                  })
                },
              },
            ]
          : [
              {
                text: '详情',
                code: 'detail',
                props: { type: 'primary' },
                onClick({ row }) {
                  detailDrawerRef.value?.open(row.id)
                },
              },
              {
                text: '同意',
                code: 'approve',
                show: hasPermission(PermissionEnum.APPROVAL_TASK_APPROVE),
                props: { type: 'success' },
                onClick({ row }) {
                  actionDialogRef.value?.open({ taskId: row.taskId, nodeName: row.taskNodeName }, 'approve')
                },
              },
              {
                text: '驳回',
                code: 'reject',
                show: hasPermission(PermissionEnum.APPROVAL_TASK_REJECT),
                props: { type: 'danger' },
                onClick({ row }) {
                  actionDialogRef.value?.open({ taskId: row.taskId, nodeName: row.taskNodeName }, 'reject')
                },
              },
              {
                text: '转交',
                code: 'transfer',
                show: hasPermission(PermissionEnum.APPROVAL_TASK_TRANSFER),
                props: { type: 'warning' },
                onClick({ row }) {
                  transferDialogRef.value?.open({ taskId: row.taskId, nodeName: row.taskNodeName })
                },
              },
              {
                text: '加签',
                code: 'addSigner',
                show: hasPermission(PermissionEnum.APPROVAL_TASK_ADD_SIGNER),
                props: { type: 'info' },
                onClick({ row }) {
                  addSignerDialogRef.value?.open({ taskId: row.taskId, nodeName: row.taskNodeName })
                },
              },
            ],
      },
    },
    request: async (params) => {
      const _params = normalizeApprovalListQuery(params)

      if (scope.value === 'all') {
        return await Apis.ApprovalTask.findPendingPage({
          data: toPayload({
            ..._params,
            onlyUnavailable: onlyUnavailable.value,
          }),
        })
      }

      return await Apis.ApprovalInstance.findTodoPage({
        data: toPayload(_params),
      })
    },
    searchCardProps: {
      shadow: 'never',
    },
    tableCardProps: {
      shadow: 'never',
    },
  }
})

function refresh() {
  pageInstance.value.getList()
}

/** 切换视图时清空已选待办，避免残留计数 */
function handleScopeChange() {
  selectedTasks.value = []
  refresh()
}

/** 批量同意：逐条提交，失败明细直接提示，成功的行刷新后自然消失 */
async function batchApprove() {
  if (selectedTasks.value.length === 0) {
    ElMessage.warning('请先选择待办')

    return
  }

  let comment = ''

  try {
    const result = await ElMessageBox.prompt(
      `确定同意选中的 ${selectedTasks.value.length} 条待办吗？`,
      '批量同意',
      {
        confirmButtonText: '同意',
        cancelButtonText: '取消',
        inputPlaceholder: '审批意见（可选）',
        inputValidator: () => true,
      },
    )

    comment = typeof result.value === 'string'
      ? result.value
      : ''
  }
  catch {
    return
  }

  const result = await Apis.ApprovalTask.batchApprove({
    data: {
      taskIds: selectedTasks.value.map(task => task.taskId),
      comment: comment || undefined,
    },
  })

  if (result.fail > 0) {
    const reasons = result.items
      .filter(item => !item.success)
      .slice(0, 3)
      .map(item => item.message)
      .filter(Boolean)
      .join('；')

    const suffix = reasons
      ? `：${reasons}`
      : ''

    ElMessage.warning(`成功 ${result.success} 条，失败 ${result.fail} 条${suffix}`)
  }
  else {
    ElMessage.success(`已同意 ${result.success} 条待办`)
  }

  selectedTasks.value = []
  refresh()
}

// 邮件深链：携带 instanceId 时直接打开详情
onMounted(() => {
  const instanceId = route.query.instanceId

  if (typeof instanceId === 'string' && instanceId) {
    detailDrawerRef.value?.open(instanceId)
  }
})
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-radio-group v-if="canReassign" v-model="scope" @change="handleScopeChange">
            <el-radio-button value="mine">
              我的待办
            </el-radio-button>
            <el-radio-button value="all">
              全部待办
            </el-radio-button>
          </el-radio-group>
          <el-switch
            v-if="scope === 'all' && canReassign"
            v-model="onlyUnavailable"
            active-text="仅看审批人不可用"
            @change="refresh"
          />
          <el-button
            v-if="scope === 'mine' && canBatchApprove"
            type="success"
            plain
            :disabled="selectedTasks.length === 0"
            @click="batchApprove"
          >
            批量同意{{ selectedTasks.length > 0 ? `（${selectedTasks.length}）` : '' }}
          </el-button>
        </el-space>
      </template>
    </plus-page>
    <ApprovalActionDialog ref="actionDialogRef" @success="refresh" />
    <ApprovalTransferDialog ref="transferDialogRef" @success="refresh" />
    <ApprovalAddSignerDialog ref="addSignerDialogRef" @success="refresh" />
    <ApprovalReassignDialog ref="reassignDialogRef" @success="refresh" />
    <ApprovalDetailDrawer ref="detailDrawerRef" />
  </div>
</template>
