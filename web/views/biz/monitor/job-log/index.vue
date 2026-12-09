<script setup lang="ts">
/**
 * 调度日志页：展示定时任务的执行方式、状态、耗时与结果。
 * 查询条件中的开始时间区间需整理成后端扁平入参。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { Icon } from '@iconify/vue'
import { ElTag, ElText } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref, unref } from 'vue'
import { JobRunStatusEnum, JobTriggerTypeEnum, PermissionEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'
import { useDetail, useLogOperations } from './hooks'

const pageInstance = usePageInstance()
const selectedIds = ref<string[]>([])

const columns = computed<PlusColumn[]>(() => [
  {
    label: '任务名称',
    prop: 'jobName',
    minWidth: 140,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '任务处理器',
    prop: 'jobKey',
    minWidth: 150,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '执行方式',
    prop: 'triggerType',
    valueType: 'select',
    options: JobTriggerTypeEnum.items,
    minWidth: 100,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '执行状态',
    prop: 'status',
    valueType: 'select',
    options: JobRunStatusEnum.items,
    minWidth: 100,
    tableColumnProps: {
      align: 'center',
    },
    render: value => h(ElTag, {
      type: value === JobRunStatusEnum.SUCCESS
        ? 'success'
        : 'danger',
    }, {
      default: () => JobRunStatusEnum.label(value as never),
    }),
  },
  {
    label: '触发人',
    prop: 'triggerBy',
    hideInSearch: true,
    renderField: value => value ?? '-',
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '耗时',
    prop: 'costTime',
    hideInSearch: true,
    renderField: value => h(ElText, { type: 'warning' }, {
      default: () => `${value} ms`,
    }),
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '开始时间',
    prop: 'startedAt',
    valueType: 'date-picker',
    fieldProps: {
      type: 'datetimerange',
    },
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '执行结果',
    prop: 'message',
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
    label: '失败信息',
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
            text: '详情',
            code: 'info',
            props: { type: 'primary' },
            onClick({ row }) {
              showDetail(row)
            },
          },
          {
            text: '删除',
            code: 'delete',
            show: hasPermission(PermissionEnum.MONITOR_JOB_LOG_REMOVE),
            props: { type: 'warning' },
            confirm: {
              message: '确定删除该调度日志吗？',
              options: {
                type: 'warning',
              },
            },
            onConfirm({ row }) {
              confirmRemove([row.id])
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

      // 后端只接受 beginTime/endTime，这里把日期选择器的区间拆开并删除原字段
      if (_params.startedAt) {
        Reflect.set(_params, 'beginTime', _params.startedAt[0])
        Reflect.set(_params, 'endTime', _params.startedAt[1])
      }

      Reflect.deleteProperty(_params, 'startedAt')

      return await Apis.MonitorJobLog.findPage({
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

const { detailVisible, detailValues, detailDialogProps, detailFormProps, showDetail, closeDetail } = useDetail()
const { confirmRemove, confirmClear } = useLogOperations({ pageInstance, selectedIds })
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-button v-permission="PermissionEnum.MONITOR_JOB_LOG_REMOVE" type="danger" @click="confirmRemove([], true)">
            <template #icon>
              <Icon icon="ep:delete" />
            </template>
            {{ '批量删除' }}
          </el-button>
          <el-button v-permission="PermissionEnum.MONITOR_JOB_LOG_CLEAR" type="danger" plain @click="confirmClear">
            <template #icon>
              <Icon icon="ep:delete-filled" />
            </template>
            {{ '清空' }}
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
