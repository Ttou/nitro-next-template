<script setup lang="ts">
/**
 * 我的申请：按状态与申请时间筛选自己发起的审批实例，支持发起、查看详情与撤回。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import type { SysApprovalInstanceEntityDto } from '~web/apis/globals'
import { Icon } from '@iconify/vue'
import { ElNotification } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, unref, useTemplateRef } from 'vue'
import { ApprovalInstanceStatusEnum, PermissionEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'
import { ApprovalDetailDrawer, ApprovalSubmitDialog } from '../components'
import { formatTime, renderInstanceStatus } from '../utils'

const pageInstance = usePageInstance()
const detailDrawerRef = useTemplateRef<{ open: (id: string) => void }>('detailDrawerRef')
const submitDialogRef = useTemplateRef<{ open: () => void, openResubmit: (instance: SysApprovalInstanceEntityDto) => void }>('submitDialogRef')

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
    label: '模板',
    prop: 'templateSnapshot',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
      minWidth: 120,
    },
    render: value => h('span', (value as { templateName?: string } | null)?.templateName ?? '-'),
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
        buttons: [
          {
            text: '详情',
            code: 'detail',
            show: hasPermission(PermissionEnum.APPROVAL_INSTANCE_DETAIL),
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
            onClick({ row }) {
              submitDialogRef.value?.openResubmit(row as SysApprovalInstanceEntityDto)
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
      const _params = cloneDeep(params)

      // 后端按实例创建时间过滤，日期区间拆成 beginTime/endTime
      if (_params.createdAt) {
        Reflect.set(_params, 'beginTime', _params.createdAt[0])
        Reflect.set(_params, 'endTime', _params.createdAt[1])
      }

      Reflect.deleteProperty(_params, 'createdAt')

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

function refresh() {
  pageInstance.value.getList()
}
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-button v-permission="PermissionEnum.APPROVAL_INSTANCE_SUBMIT" type="primary" @click="submitDialogRef?.open()">
          <template #icon>
            <Icon icon="ep:plus" />
          </template>
          发起审批
        </el-button>
      </template>
    </plus-page>
    <ApprovalSubmitDialog ref="submitDialogRef" @success="refresh" />
    <ApprovalDetailDrawer ref="detailDrawerRef" />
  </div>
</template>
