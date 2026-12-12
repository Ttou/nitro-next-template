<script setup lang="ts">
/**
 * 抄送我的：按抄送记录分页展示知会到的审批，支持按已读状态与申请时间筛选。
 *
 * 抄送不参与审批，页面只提供详情；打开详情即标记已读，关闭后刷新列表去掉未读标记。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { ElTag } from 'element-plus'
import { computed, h, onMounted, unref, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import { ApprovalInstanceStatusEnum, YesOrNoEnum } from '~shared/enums'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'
import { ApprovalDetailDrawer } from '../components'
import { normalizeApprovalListQuery } from '../query'
import { formatTime, renderInstanceStatus } from '../utils'

const route = useRoute()
const pageInstance = usePageInstance()
const detailDrawerRef = useTemplateRef<{ open: (id: string) => void }>('detailDrawerRef')

/** 抄送记录的已读状态，与实例状态分开筛选 */
const READ_OPTIONS = [
  { label: '未读', value: YesOrNoEnum.NO },
  { label: '已读', value: YesOrNoEnum.YES },
]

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
    label: '审批状态',
    prop: 'status',
    valueType: 'select',
    options: ApprovalInstanceStatusEnum.items,
    tableColumnProps: {
      align: 'center',
    },
    render: value => renderInstanceStatus(String(value)),
  },
  {
    label: '已读状态',
    prop: 'isRead',
    valueType: 'select',
    options: READ_OPTIONS,
    tableColumnProps: {
      align: 'center',
      width: 100,
    },
    render: value => h(ElTag, {
      type: value === YesOrNoEnum.YES
        ? 'info'
        : 'warning',
    }, () => value === YesOrNoEnum.YES
      ? '已读'
      : '未读'),
  },
  {
    label: '抄送时间',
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
      showNumber: 4,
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

      return await Apis.ApprovalInstance.findCcPage({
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
    <plus-page ref="pageInstance" v-bind="pageProps" />
    <ApprovalDetailDrawer ref="detailDrawerRef" @closed="refresh" />
  </div>
</template>
