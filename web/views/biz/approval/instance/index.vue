<script setup lang="ts">
/**
 * 我的申请 / 全部审批：普通用户只看自己发起的实例，管理员可切换到全量视图。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import type { SysApprovalInstanceEntityDto } from '~web/apis/globals'
import { Icon } from '@iconify/vue'
import { ElNotification } from 'element-plus'
import { computed, h, onMounted, ref, unref, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import { ApprovalInstanceStatusEnum, PermissionEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'
import { ApprovalDetailDrawer, ApprovalSubmitDialog } from '../components'
import { normalizeApprovalListQuery } from '../query'
import { formatTime, renderInstanceStatus } from '../utils'

const route = useRoute()
const pageInstance = usePageInstance()
const detailDrawerRef = useTemplateRef<{ open: (id: string) => void }>('detailDrawerRef')
const submitDialogRef = useTemplateRef<{ open: () => void, openResubmit: (instance: SysApprovalInstanceEntityDto) => void }>('submitDialogRef')

/** 管理员可切换到全部审批视图 */
const scope = ref<'mine' | 'all'>('mine')
const canViewAll = computed(() => hasPermission(PermissionEnum.APPROVAL_INSTANCE_FIND_ALL))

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
  ...(scope.value === 'all'
    ? [
        {
          label: '发起人',
          prop: 'applicantName',
          hideInSearch: true,
          tableColumnProps: {
            align: 'center',
            width: 120,
          },
        },
      ]
    : []),
  {
    label: '模板',
    prop: 'templateName',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
      minWidth: 120,
    },
    render: value => h('span', value
      ? String(value)
      : '-'),
  },
  {
    label: '状态',
    prop: 'status',
    valueType: 'select',
    options: ApprovalInstanceStatusEnum.items,
    tableColumnProps: {
      align: 'center',
    },
    render: value => renderInstanceStatus(String(value)),
  },
  {
    label: '当前节点',
    prop: 'currentNodeOrder',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
    render: (value, { row }) => h('span', row.status === ApprovalInstanceStatusEnum.PENDING
      ? `第 ${value} 节点`
      : '已结束'),
  },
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
    render: value => formatTime(String(value)),
  },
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
      indexTableColumnProps: {
        label: '序号',
      },
      actionBar: {
        actionBarTableColumnProps: {
          align: 'center',
        },
        buttons: scope.value === 'all'
          ? [
              {
                text: '详情',
                code: 'detail',
                props: { type: 'primary' },
                onClick({ row }) {
                  detailDrawerRef.value?.open(row.id)
                },
              },
              {
                text: '催办',
                code: 'remind',
                show: row => row.status === ApprovalInstanceStatusEnum.PENDING
                  && hasPermission(PermissionEnum.APPROVAL_INSTANCE_REMIND),
                props: { type: 'warning' },
                confirm: {
                  message: ({ row }) => `确定催办【${row.title}】的当前审批人吗？`,
                  options: {
                    type: 'warning',
                  },
                },
                onConfirm({ row }) {
                  handleRemind(row.id)
                },
              },
              {
                text: '重试',
                code: 'retry',
                show: row => hasPermission(PermissionEnum.APPROVAL_INSTANCE_RETRY)
                  && row.workflowStatus === 'failed',
                props: { type: 'danger' },
                confirm: {
                  message: ({ row }) => `确定重试【${row.title}】的审批工作流吗？`,
                  options: {
                    type: 'warning',
                  },
                },
                onConfirm({ row }) {
                  handleRetry(row.id)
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
                text: '重新提交',
                code: 'resubmit',
                // 只有被驳回的单据可以重新提交，用原模板与表单内容预填
                show: row => row.status === ApprovalInstanceStatusEnum.REJECTED
                  && hasPermission(PermissionEnum.APPROVAL_INSTANCE_SUBMIT),
                props: { type: 'success' },
                async onClick({ row }) {
                  // 列表只返回摘要，重新提交前再取一次详情拿表单值与模板快照
                  const detail = await Apis.ApprovalInstance.findDetail({
                    pathParams: { id: row.id },
                  })

                  submitDialogRef.value?.openResubmit(detail.instance)
                },
              },
              {
                text: '催办',
                code: 'remind',
                show: row => row.status === ApprovalInstanceStatusEnum.PENDING
                  && hasPermission(PermissionEnum.APPROVAL_INSTANCE_REMIND),
                props: { type: 'warning' },
                confirm: {
                  message: ({ row }) => `确定催办【${row.title}】的当前审批人吗？`,
                  options: {
                    type: 'warning',
                  },
                },
                onConfirm({ row }) {
                  handleRemind(row.id)
                },
              },
              {
                text: '撤回',
                code: 'cancel',
                show: hasPermission(PermissionEnum.APPROVAL_INSTANCE_CANCEL),
                props: row => ({
                  type: 'warning',
                  disabled: row.status !== ApprovalInstanceStatusEnum.PENDING,
                }),
                confirm: {
                  message: ({ row }) => `确定撤回【${row.title}】吗？`,
                  options: {
                    type: 'warning',
                  },
                },
                onConfirm({ row }) {
                  handleCancel(row.id)
                },
              },
              {
                text: '重试',
                code: 'retry',
                // 只在工作流真实失败时出现，避免误导正常在途实例
                show: row => hasPermission(PermissionEnum.APPROVAL_INSTANCE_RETRY)
                  && row.workflowStatus === 'failed',
                props: { type: 'danger' },
                confirm: {
                  message: ({ row }) => `确定重试【${row.title}】的审批工作流吗？`,
                  options: {
                    type: 'warning',
                  },
                },
                onConfirm({ row }) {
                  handleRetry(row.id)
                },
              },
            ],
      },
    },
    request: async (params) => {
      const _params = normalizeApprovalListQuery(params)

      if (scope.value === 'all') {
        return await Apis.ApprovalInstance.findAllPage({
          data: toPayload(_params),
        })
      }

      return await Apis.ApprovalInstance.findMinePage({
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

async function handleCancel(id: string) {
  await Apis.ApprovalInstance.cancel({
    pathParams: { id },
    data: { reason: '发起人主动撤回' },
  })

  ElNotification.success({
    title: '通知',
    message: '撤回成功',
  })
  pageInstance.value.getList()
}

/** 失败实例重试：由工作流从 journal 继续执行，页面刷新后看 workflowStatus 变化 */
async function handleRetry(id: string) {
  await Apis.ApprovalInstance.retryWorkflow({
    pathParams: { id },
  })

  ElNotification.success({
    title: '通知',
    message: '已提交重试',
  })
  pageInstance.value.getList()
}

/** 催办：再次通知当前节点审批人，超次后由工作流升级通知管理员 */
async function handleRemind(id: string) {
  await Apis.ApprovalInstance.remind({
    pathParams: { id },
  })

  ElNotification.success({
    title: '通知',
    message: '已提醒当前审批人',
  })
}

function refresh() {
  pageInstance.value.getList()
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
          <el-radio-group v-if="canViewAll" v-model="scope" @change="refresh">
            <el-radio-button value="mine">
              我的申请
            </el-radio-button>
            <el-radio-button value="all">
              全部审批
            </el-radio-button>
          </el-radio-group>
          <el-button v-permission="PermissionEnum.APPROVAL_INSTANCE_SUBMIT" type="primary" @click="submitDialogRef?.open()">
            <template #icon>
              <Icon icon="ep:plus" />
            </template>
            发起审批
          </el-button>
        </el-space>
      </template>
    </plus-page>
    <ApprovalSubmitDialog ref="submitDialogRef" @success="refresh" />
    <ApprovalDetailDrawer ref="detailDrawerRef" />
  </div>
</template>
