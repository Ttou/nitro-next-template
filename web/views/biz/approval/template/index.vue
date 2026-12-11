<script setup lang="ts">
/**
 * 审批模板管理：分页维护模板、表单字段与审批节点。
 *
 * 启停用直接切换列表里的开关；删除为软删除，在途实例使用提交时的快照不受影响。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { Icon } from '@iconify/vue'
import { ElMessage, ElMessageBox, ElNotification, ElSwitch } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref, unref, useTemplateRef } from 'vue'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'
import { ApprovalTemplateDrawer } from '../components'
import { formatTime } from '../utils'

const pageInstance = usePageInstance()
const selectedIds = ref<string[]>([])
const togglingId = ref('')
const templateDrawerRef = useTemplateRef<{ open: (id?: string) => void }>('templateDrawerRef')

const columns = computed<PlusColumn[]>(() => [
  {
    label: '模板名称',
    prop: 'templateName',
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '模板标识',
    prop: 'templateKey',
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '分类',
    prop: 'category',
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '版本',
    prop: 'version',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
      width: 80,
    },
  },
  {
    label: '是否启用',
    prop: 'isAvailable',
    hideInSearch: true,
    hideInForm: true,
    tableColumnProps: {
      align: 'center',
      minWidth: 100,
    },
    render: (value, { row }) => h(ElSwitch, {
      modelValue: value === YesOrNoEnum.YES,
      loading: togglingId.value === row.id,
      disabled: !hasPermission(PermissionEnum.APPROVAL_TEMPLATE_UPDATE),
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
      isSelection: true,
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
            show: hasPermission(PermissionEnum.APPROVAL_TEMPLATE_UPDATE),
            props: { type: 'success' },
            onClick({ row }) {
              templateDrawerRef.value?.open(row.id)
            },
          },
          {
            text: '删除',
            code: 'delete',
            show: hasPermission(PermissionEnum.APPROVAL_TEMPLATE_REMOVE),
            props: { type: 'warning' },
            confirm: {
              message: ({ row }) => `确定删除【${row.templateName}】吗？`,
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
      onSelectionChange: (data: any[]) => {
        selectedIds.value = Array.from(data, item => item.id)
      },
    },
    request: async (params) => {
      const _params = cloneDeep(params)

      // 后端按创建时间过滤，日期区间拆成 beginTime/endTime
      if (_params.createdAt) {
        Reflect.set(_params, 'beginTime', _params.createdAt[0])
        Reflect.set(_params, 'endTime', _params.createdAt[1])
      }

      Reflect.deleteProperty(_params, 'createdAt')

      return await Apis.ApprovalTemplate.findPage({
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

async function handleRemove(ids: string[]) {
  await Apis.ApprovalTemplate.remove({
    data: { ids },
  })

  ElNotification.success({
    title: '通知',
    message: '删除成功',
  })
  pageInstance.value.getList()
}

/** 批量删除入口：先校验勾选，再确认 */
function confirmRemove(ids: string[]) {
  if (ids.length === 0) {
    ElMessage.warning('请选择要删除的数据')
    return
  }

  ElMessageBox.confirm(`确定删除选中的 ${ids.length} 个模板吗？`, {
    type: 'warning',
    title: '提示',
  })
    .then(() => handleRemove(ids))
    .catch(() => {})
}

async function toggleAvailable(id: string) {
  try {
    togglingId.value = id
    await Apis.ApprovalTemplate.toggleAvailable({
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
          <el-button v-permission="PermissionEnum.APPROVAL_TEMPLATE_CREATE" type="primary" @click="templateDrawerRef?.open()">
            <template #icon>
              <Icon icon="ep:plus" />
            </template>
            添加
          </el-button>
          <el-button v-permission="PermissionEnum.APPROVAL_TEMPLATE_REMOVE" type="danger" @click="confirmRemove(selectedIds)">
            <template #icon>
              <Icon icon="ep:delete" />
            </template>
            批量删除
          </el-button>
        </el-space>
      </template>
    </plus-page>
    <ApprovalTemplateDrawer ref="templateDrawerRef" @success="refresh" />
  </div>
</template>
