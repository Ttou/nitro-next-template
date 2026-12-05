import type { PlusColumn, PlusDialogProps, PlusFormProps } from 'plus-pro-components'
import type { ISysJobLogEntityDto } from '~web/apis/globals'
import { ElTag } from 'element-plus'
import { computed, h, ref, unref } from 'vue'
import { JobRunStatusEnum, JobTriggerTypeEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'

/** 调度日志详情：只读展示状态、耗时与完整结果/失败堆栈 */
export function useDetail() {
  const detailVisible = ref(false)
  const detailValues = ref<Partial<ISysJobLogEntityDto>>({})

  const columns = computed<PlusColumn[]>(() => [
    {
      label: '任务名称',
      prop: 'jobName',
      fieldProps: { disabled: true },
    },
    {
      label: '任务处理器',
      prop: 'jobKey',
      fieldProps: { disabled: true },
    },
    {
      label: '执行方式',
      prop: 'triggerType',
      renderField: value => JobTriggerTypeEnum.label(value as never),
    },
    {
      label: '执行状态',
      prop: 'status',
      renderField: value => h(ElTag, {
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
      renderField: value => value ?? '-',
    },
    {
      label: '耗时',
      prop: 'costTime',
      renderField: value => `${value} ms`,
    },
    {
      label: '开始时间',
      prop: 'startedAt',
      renderField: value => formatTime(value as string),
    },
    {
      label: '结束时间',
      prop: 'endedAt',
      renderField: value => value
        ? formatTime(value as string)
        : '-',
    },
    {
      label: '执行结果',
      prop: 'message',
      valueType: 'textarea',
      colProps: { span: 24 },
      fieldProps: {
        rows: 6,
        readonly: true,
        placeholder: '无',
      },
    },
    {
      label: '失败信息',
      prop: 'errorMsg',
      valueType: 'textarea',
      colProps: { span: 24 },
      fieldProps: {
        rows: 8,
        readonly: true,
        placeholder: '无',
      },
    },
  ])

  const detailDialogProps = computed<PlusDialogProps>(() => ({
    title: '执行详情',
    width: '900px',
    hasFooter: false,
    destroyOnClose: true,
  }))

  const detailFormProps = computed<PlusFormProps>(() => ({
    labelWidth: '120px',
    labelPosition: 'right',
    colProps: {
      span: 12,
    },
    columns: unref(columns),
  }))

  function showDetail(params: Partial<ISysJobLogEntityDto>) {
    Object.assign(detailValues.value, params)
    detailVisible.value = true
  }

  function closeDetail() {
    detailValues.value = Object.create({})
  }

  return {
    detailVisible,
    detailValues,
    detailDialogProps,
    detailFormProps,
    showDetail,
    closeDetail,
  }
}
