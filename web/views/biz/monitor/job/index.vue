<script setup lang="ts">
/**
 * 定时任务管理页：维护任务名称、处理器、Cron 与启用状态。
 * 启停即时同步 BullMQ 调度器；「执行一次」只入队，结果在调度日志中查看。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { Icon } from '@iconify/vue'
import { CronElementPlus } from '@vue-js-cron/element-plus'
import { ElSwitch } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, onMounted, ref, unref } from 'vue'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'
import { useCreate, useRemove, useRun, useTaskOptions, useToggleAvailable, useUpdate } from './hooks'
import '@vue-js-cron/element-plus/dist/element-plus.css'

const pageInstance = usePageInstance()
const selectedIds = ref<string[]>([])

const { taskOptions, loadTaskOptions } = useTaskOptions()
const jobKeyOptions = computed(() => taskOptions.value.map(item => ({
  label: item.jobName,
  value: item.jobKey,
})))

const columns = computed<PlusColumn[]>(() => [
  {
    label: '任务名称',
    prop: 'jobName',
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '任务处理器',
    prop: 'jobKey',
    valueType: 'select',
    options: jobKeyOptions.value,
    fieldProps: {
      disabled: unref(updateVisible),
    },
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: 'Cron 表达式',
    prop: 'cronExpression',
    hideInSearch: true,
    colProps: { span: 24 },
    formItemProps: { class: 'cron-form-item' },
    renderField: (value, onChange) => h(CronElementPlus, {
      'modelValue': typeof value === 'string'
        ? value
        : '',
      'format': { inherit: 'crontab', seconds: true },
      'locale': 'zh',
      'cols': {
        second: 6,
        minute: 6,
        hour: 4,
        day: 7,
      },
      'buttonProps': {
        plain: true,
        size: 'small',
      },
      'onUpdate:modelValue': onChange,
    }),
    tableColumnProps: {
      align: 'center',
      showOverflowTooltip: true,
    },
  },
  {
    label: '是否启用',
    prop: 'isAvailable',
    valueType: 'select',
    options: YesOrNoEnum.items,
    minWidth: 100,
    tableColumnProps: {
      align: 'center',
    },
    render: (value, { row }) => h(ElSwitch, {
      modelValue: value === YesOrNoEnum.YES,
      loading: togglingId.value === row.id,
      disabled: !hasPermission(PermissionEnum.MONITOR_JOB_TOGGLE_AVAILABLE),
      onChange: (next: string | number | boolean) => toggleAvailable({
        row,
        value: Boolean(next),
      }),
    }),
  },
  {
    label: '下次执行时间',
    prop: 'nextRunAt',
    hideInSearch: true,
    hideInForm: true,
    minWidth: 180,
    render: value => value
      ? formatTime(value as string)
      : '-',
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '备注',
    prop: 'remark',
    hideInSearch: true,
    fieldProps: {
      type: 'textarea',
      rows: 3,
    },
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
    },
  },
  {
    label: '更新时间',
    prop: 'updatedAt',
    valueType: 'date-picker',
    hideInSearch: true,
    hideInForm: true,
    tableColumnProps: {
      align: 'center',
    },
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
            text: '执行一次',
            code: 'run',
            show: hasPermission(PermissionEnum.MONITOR_JOB_RUN),
            props: { type: 'primary' },
            confirm: {
              message: ({ row }) => `确定立即执行【${row.jobName}】吗？`,
              options: {
                type: 'warning',
              },
            },
            onConfirm({ row }) {
              run(row.id)
            },
          },
          {
            text: '编辑',
            code: 'update',
            show: hasPermission(PermissionEnum.MONITOR_JOB_UPDATE),
            props: { type: 'success' },
            onClick({ row }) {
              showUpdate(row)
            },
          },
          {
            text: '删除',
            code: 'delete',
            show: hasPermission(PermissionEnum.MONITOR_JOB_REMOVE),
            props: { type: 'warning' },
            confirm: {
              message: ({ row }) => `确定删除【${row.jobName}】吗？`,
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
      if (_params.createdAt) {
        Reflect.set(_params, 'beginTime', _params.createdAt[0])
        Reflect.set(_params, 'endTime', _params.createdAt[1])
      }

      Reflect.deleteProperty(_params, 'createdAt')

      return await Apis.MonitorJob.findPage({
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

const { createVisible, createValues, createDrawerProps, showCreate, confirmCreate } = useCreate({ pageInstance, columns })
const { updateVisible, updateValues, updateDrawerProps, showUpdate, confirmUpdate } = useUpdate({ pageInstance, columns })
const { confirmRemove } = useRemove({ pageInstance, selectedIds })
const { run } = useRun()
const { togglingId, toggleAvailable } = useToggleAvailable({ pageInstance })

onMounted(() => {
  loadTaskOptions()
})
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-button v-permission="PermissionEnum.MONITOR_JOB_CREATE" type="primary" @click="showCreate">
            <template #icon>
              <Icon icon="ep:plus" />
            </template>
            {{ '添加' }}
          </el-button>
          <el-button v-permission="PermissionEnum.MONITOR_JOB_REMOVE" type="danger" @click="confirmRemove(selectedIds, true)">
            <template #icon>
              <Icon icon="ep:delete" />
            </template>
            {{ '批量删除' }}
          </el-button>
        </el-space>
      </template>
    </plus-page>
    <!-- 新增 -->
    <plus-drawer-form
      v-model:visible="createVisible"
      v-model="createValues"
      v-bind="createDrawerProps"
      @confirm="confirmCreate"
    />
    <!-- 更新 -->
    <plus-drawer-form
      v-model:visible="updateVisible"
      v-model="updateValues"
      v-bind="updateDrawerProps"
      @confirm="confirmUpdate"
    />
  </div>
</template>

<style>
/* 抽屉内容会被 teleport，Cron 行改用全局类让标签置于上方并独占整行 */
.cron-form-item {
  flex-direction: column;
  align-items: flex-start;
}

.cron-form-item .el-form-item__label {
  width: auto !important;
  padding: 0 0 8px;
}

.cron-form-item .el-form-item__content {
  width: 100%;
  margin-left: 0 !important;
}
</style>
