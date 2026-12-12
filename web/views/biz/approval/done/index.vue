<script setup lang="ts">
/**
 * 我审批的：分页展示当前用户处理过的任务（含会签被跳过），支持查看详情。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { computed, unref, useTemplateRef } from 'vue'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'
import { ApprovalDetailDrawer } from '../components'
import { normalizeApprovalListQuery } from '../query'
import { formatTime, renderTaskStatus } from '../utils'

const pageInstance = usePageInstance()
const detailDrawerRef = useTemplateRef<{ open: (id: string) => void }>('detailDrawerRef')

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
    label: '处理结果',
    prop: 'taskStatus',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
    render: value => renderTaskStatus(String(value)),
  },
  {
    label: '处理时间',
    prop: 'taskActedAt',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
      width: 170,
    },
    render: value => formatTime(value
      ? String(value)
      : null),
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
            props: { type: 'primary' },
            onClick({ row }) {
              detailDrawerRef.value?.open(row.id)
            },
          },
        ],
      },
    },
    request: async (params) => {
      const _params = normalizeApprovalListQuery(params)

      return await Apis.ApprovalInstance.findDonePage({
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
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps" />
    <ApprovalDetailDrawer ref="detailDrawerRef" />
  </div>
</template>
