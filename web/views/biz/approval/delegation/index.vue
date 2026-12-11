<script setup lang="ts">
/**
 * 审批委托：维护自己的委托规则，生效期内新产生的待办自动改派给代理人。
 *
 * 启停用直接切换列表开关；删除为物理删除，已生成的待办保留委托来源快照。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { Icon } from '@iconify/vue'
import { ElNotification, ElSwitch } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref, unref, useTemplateRef } from 'vue'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'
import { ApprovalDelegationDialog } from '../components'
import { formatTime, renderDelegationStatus } from '../utils'

const pageInstance = usePageInstance()
const togglingId = ref('')
const delegationDialogRef = useTemplateRef<{
  open: (row?: {
    id: string
    delegateId: string
    beginTime: string | Date
    endTime: string | Date
    remark?: string | null
    isAvailable: string
  }) => void
}>('delegationDialogRef')

const columns = computed<PlusColumn[]>(() => [
  {
    label: '代理人',
    prop: 'delegateName',
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '生效时间',
    prop: 'beginTime',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
      minWidth: 300,
    },
    render: (value, { row }) => `${formatTime(String(value))} ~ ${formatTime(row.endTime)}`,
  },
  {
    label: '状态',
    prop: 'status',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
      width: 100,
    },
    render: value => renderDelegationStatus(String(value)),
  },
  {
    label: '是否启用',
    prop: 'isAvailable',
    valueType: 'select',
    options: [
      { label: '启用', value: YesOrNoEnum.YES },
      { label: '停用', value: YesOrNoEnum.NO },
    ],
    hideInForm: true,
    tableColumnProps: {
      align: 'center',
      width: 100,
    },
    render: (value, { row }) => h(ElSwitch, {
      modelValue: value === YesOrNoEnum.YES,
      loading: togglingId.value === row.id,
      disabled: !hasPermission(PermissionEnum.APPROVAL_DELEGATION_UPDATE),
      onChange: () => toggleAvailable(row.id),
    }),
  },
  {
    label: '备注',
    prop: 'remark',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
      showOverflowTooltip: true,
    },
  },
  {
    label: '创建时间',
    prop: 'createdAt',
    hideInSearch: true,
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
            text: '编辑',
            code: 'update',
            show: hasPermission(PermissionEnum.APPROVAL_DELEGATION_UPDATE),
            props: { type: 'success' },
            onClick({ row }) {
              delegationDialogRef.value?.open(row)
            },
          },
          {
            text: '删除',
            code: 'delete',
            show: hasPermission(PermissionEnum.APPROVAL_DELEGATION_REMOVE),
            props: { type: 'warning' },
            confirm: {
              message: ({ row }) => `确定删除委托给【${row.delegateName}】的规则吗？`,
              options: {
                type: 'warning',
              },
            },
            onConfirm({ row }) {
              handleRemove([row.id])
            },
          },
        ],
      },
    },
    request: async (params) => {
      return await Apis.ApprovalDelegation.findPage({
        data: toPayload(cloneDeep(params)),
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

async function handleRemove(ids: string[]) {
  await Apis.ApprovalDelegation.remove({
    data: { ids },
  })

  ElNotification.success({
    title: '通知',
    message: '删除成功',
  })
  pageInstance.value.getList()
}

async function toggleAvailable(id: string) {
  try {
    togglingId.value = id
    await Apis.ApprovalDelegation.toggleAvailable({
      pathParams: { id },
    })
    ElNotification.success({
      title: '通知',
      message: '操作成功',
    })
    pageInstance.value.getList()
  }
  finally {
    togglingId.value = ''
  }
}

function refresh() {
  pageInstance.value.getList()
}
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-button v-permission="PermissionEnum.APPROVAL_DELEGATION_CREATE" type="primary" @click="delegationDialogRef?.open()">
            <template #icon>
              <Icon icon="ep:plus" />
            </template>
            添加
          </el-button>
        </el-space>
      </template>
    </plus-page>
    <ApprovalDelegationDialog ref="delegationDialogRef" @success="refresh" />
  </div>
</template>
