<script setup lang="ts">
/**
 * 待我审批：分页展示当前用户的待办任务，支持查看详情、同意、驳回、转交与加签。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, unref, useTemplateRef } from 'vue'
import { PermissionEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'
import { ApprovalActionDialog, ApprovalAddSignerDialog, ApprovalDetailDrawer, ApprovalTransferDialog } from '../components'
import { formatTime, renderTaskStatus } from '../utils'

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
  {
    label: '委托来源',
    prop: 'taskOriginApproverName',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
      width: 140,
    },
    render: value => value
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
    render: value => renderTaskStatus(String(value)),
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
        // 详情 / 同意 / 驳回 / 转交 四个按钮全部平铺，默认只展示 3 个会折叠成「更多」
        showNumber: 4,
        width: 250,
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
      const _params = cloneDeep(params)

      // 后端按实例创建时间过滤，日期区间拆成 beginTime/endTime
      if (_params.createdAt) {
        Reflect.set(_params, 'beginTime', _params.createdAt[0])
        Reflect.set(_params, 'endTime', _params.createdAt[1])
      }

      Reflect.deleteProperty(_params, 'createdAt')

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
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps" />
    <ApprovalActionDialog ref="actionDialogRef" @success="refresh" />
    <ApprovalTransferDialog ref="transferDialogRef" @success="refresh" />
    <ApprovalAddSignerDialog ref="addSignerDialogRef" @success="refresh" />
    <ApprovalDetailDrawer ref="detailDrawerRef" />
  </div>
</template>
