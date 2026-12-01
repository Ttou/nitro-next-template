<script setup lang="ts">
/**
 * 操作日志页：记录后台操作模块、请求状态与耗时，支持详情、删除、清空与导出。
 * 列表只返回摘要字段，详情需按 id 再查询完整记录。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { Icon } from '@iconify/vue'
import { ElTag, ElText } from 'element-plus'
import { omit } from 'es-toolkit'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref, unref } from 'vue'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'
import { useLogOperations } from '../hooks/useLogOperations'

const pageInstance = usePageInstance()
const selectedIds = ref<string[]>([])

const businessTypeLabelMap = new Map(OperLogBusinessTypeEnum.items.map(item => [item.value, item.label]))

const columns = computed<PlusColumn[]>(() => [
  {
    label: '操作模块',
    prop: 'title',
    minWidth: 120,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '业务类型',
    prop: 'businessType',
    minWidth: 100,
    valueType: 'select',
    options: OperLogBusinessTypeEnum.items,
    tableColumnProps: {
      align: 'center',
    },
    render(value) {
      return h(ElTag, { type: 'info' }, {
        default: () => businessTypeLabelMap.get(value) ?? value,
      })
    },
  },
  {
    label: '操作方法',
    prop: 'method',
    minWidth: 260,
    valueType: 'text',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '请求方式',
    prop: 'requestMethod',
    minWidth: 100,
    valueType: 'tag',
    fieldProps: value => ({
      type: value === 'DELETE'
        ? 'danger'
        : 'success',
    }),
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '操作人',
    prop: 'operName',
    minWidth: 120,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '请求地址',
    prop: 'operUrl',
    minWidth: 220,
    valueType: 'text',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '请求IP',
    prop: 'operIp',
    minWidth: 120,
    valueType: 'text',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '请求地点',
    prop: 'location',
    minWidth: 120,
    valueType: 'text',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '请求状态',
    prop: 'status',
    minWidth: 100,
    valueType: 'tag',
    fieldProps: value => ({
      type: value < 400
        ? 'success'
        : 'danger',
    }),
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '耗时',
    prop: 'costTime',
    minWidth: 100,
    render(value) {
      return h(ElText, { type: 'warning' }, {
        default: () => `${value} ms`,
      })
    },
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '操作时间',
    prop: 'operateTime',
    width: 200,
    valueType: 'date-picker',
    fieldProps: {
      type: 'datetimerange',
    },
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '请求参数',
    prop: 'operParam',
    valueType: 'textarea',
    fieldProps: {
      rows: 4,
      readonly: true,
      placeholder: '无',
    },
    hideInSearch: true,
    hideInTable: true,
  },
  {
    label: '错误信息',
    prop: 'errorMsg',
    valueType: 'textarea',
    fieldProps: {
      rows: 4,
      readonly: true,
      placeholder: '无',
    },
    hideInSearch: true,
    hideInTable: true,
  },
])

/** 将操作时间区间拆成后端约定的 beginTime/endTime */
function buildParams(params: Record<string, any>) {
  const _params = cloneDeep(params)

  if (_params?.operateTime) {
    Reflect.set(_params, 'beginTime', _params.operateTime[0])
    Reflect.set(_params, 'endTime', _params.operateTime[1])
  }

  Reflect.deleteProperty(_params, 'operateTime')

  return _params
}

const pageProps = computed<PlusPageProps>(() => {
  return {
    columns: unref(columns),
    search: {
      showNumber: 3,
      labelWidth: 100,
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
            text: '详情',
            code: 'info',
            show: hasPermission(PermissionEnum.MONITOR_OPER_LOG_FIND_PAGE),
            props: () => ({
              type: 'primary',
            }),
            onClick({ row }) {
              showDetail(row)
            },
          },
          {
            text: '删除',
            code: 'delete',
            show: hasPermission(PermissionEnum.MONITOR_OPER_LOG_REMOVE),
            props: () => ({
              type: 'warning',
            }),
            confirm: {
              message: '确定删除该操作日志吗？',
              options: {
                type: 'warning',
              },
            },
            onConfirm({ row }) {
              remove([row.id])
            },
          },
        ],
      },
      onSelectionChange: (data: any[]) => {
        selectedIds.value = Array.from(data, item => item.id)
      },
    },
    request: async (params) => {
      return await Apis.MonitorOperLog.findPage({
        data: toPayload(buildParams(params)),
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

const detailVisible = ref(false)
const detailValues = ref<Record<string, unknown>>({})

const detailDialogProps = computed(() => ({
  title: '操作详情',
  width: '1000px',
  hasFooter: false,
  destroyOnClose: true,
}))

// 详情弹窗复用列表列配置，把状态/方法/时间等替换为更适合阅读的渲染方式
const detailFormProps = computed(() => ({
  labelWidth: '120px',
  labelPosition: 'right' as const,
  colProps: {
    span: 12,
  },
  columns: unref(columns).map((column) => {
    if (column.prop === 'businessType') {
      return {
        ...omit(column, ['valueType', 'options']),
        renderField(value: string) {
          return h(ElTag, { type: 'info' }, {
            default: () => businessTypeLabelMap.get(value) ?? value,
          })
        },
      }
    }
    if (column.prop === 'requestMethod') {
      return {
        ...omit(column, ['valueType', 'fieldProps']),
        renderField(value: string) {
          return h(ElTag, {
            type: value === 'DELETE'
              ? 'danger'
              : 'success',
          }, {
            default: () => value,
          })
        },
      }
    }
    if (column.prop === 'status') {
      return {
        ...omit(column, ['valueType', 'fieldProps']),
        renderField(value: number) {
          return h(ElTag, {
            type: value < 400
              ? 'success'
              : 'danger',
          }, {
            default: () => value,
          })
        },
      }
    }
    if (column.prop === 'operateTime') {
      return {
        ...omit(column, ['valueType', 'fieldProps']),
        renderField(value: string | number) {
          return h(ElText, { type: 'primary' }, {
            default: () => formatTime(value),
          })
        },
      }
    }
    if (column.prop === 'costTime') {
      return {
        ...column,
        valueType: 'text',
        fieldProps: {
          type: 'warning',
        },
      }
    }
    if ([
      'title',
      'method',
      'operName',
      'operUrl',
      'operIp',
      'location',
    ].includes(column.prop as string)) {
      return {
        ...omit(column, ['fieldProps']),
        valueType: 'text',
        fieldProps: {
          type: 'info',
        },
      }
    }
    return column
  }) as PlusColumn[],
}))

/** 详情按 id 单独请求，列表数据不含请求参数、错误信息等大字段 */
async function showDetail(row: Record<string, unknown>) {
  const record = await Apis.MonitorOperLog.findOne({
    data: { id: row.id as string },
  })

  Object.assign(detailValues.value, record)
  detailVisible.value = true
}

function closeDetail() {
  detailValues.value = Object.create({})
}

const { remove, confirmRemove, confirmClear, confirmExport } = useLogOperations({
  apis: Apis.MonitorOperLog,
  pageInstance,
  selectedIds,
  buildParams,
})
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-button v-permission="PermissionEnum.MONITOR_OPER_LOG_REMOVE" type="danger" @click="confirmRemove">
            <template #icon>
              <Icon icon="ep:delete" />
            </template>
            {{ '批量删除' }}
          </el-button>
          <el-button v-permission="PermissionEnum.MONITOR_OPER_LOG_CLEAR" type="danger" plain @click="confirmClear">
            <template #icon>
              <Icon icon="ep:delete-filled" />
            </template>
            {{ '清空' }}
          </el-button>
          <el-button v-permission="PermissionEnum.MONITOR_OPER_LOG_EXPORT" type="success" @click="confirmExport">
            <template #icon>
              <Icon icon="ep:download" />
            </template>
            {{ '导出' }}
          </el-button>
        </el-space>
      </template>
    </plus-page>
    <!-- 详情 -->
    <plus-dialog-form
      v-model:visible="detailVisible"
      v-model="detailValues"
      :dialog="detailDialogProps"
      :form="detailFormProps"
      @close="closeDetail"
    />
  </div>
</template>
