import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { ICreateMonitorJobReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { createMonitorJobReqSchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'
import { emptyPayload, toPayload, zodFormRules } from '~web/utils'

interface IUseCreateParams {
  pageInstance: Ref<PlusPageInstance>
  columns: ComputedRef<PlusColumn[]>
}

// Cron 编辑器需要一个可解析的初始值，默认每天凌晨 3 点，与内置任务保持一致
const DEFAULT_CRON_EXPRESSION = '0 0 3 * * *'

/** 定时任务新增抽屉：默认启用，提交成功后关闭并刷新列表 */
export function useCreate({ pageInstance, columns }: IUseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref<ICreateMonitorJobReqDto>({
    ...emptyPayload<ICreateMonitorJobReqDto>(),
    cronExpression: DEFAULT_CRON_EXPRESSION,
    isAvailable: YesOrNoEnum.YES,
  })
  const createConfirmLoading = ref(false)

  const createDrawerProps = computed(() => ({
    title: '新增任务',
    size: 'min(900px, 96vw)',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
    form: {
      labelWidth: '120px',
      labelPosition: 'right',
      columns: unref(columns),
      rules: zodFormRules(createMonitorJobReqSchema()),
    },
  }))

  function showCreate() {
    createValues.value = {
      ...emptyPayload<ICreateMonitorJobReqDto>(),
      cronExpression: DEFAULT_CRON_EXPRESSION,
      isAvailable: YesOrNoEnum.YES,
    }
    createVisible.value = true
  }

  async function confirmCreate(values: FieldValues) {
    try {
      createConfirmLoading.value = true

      await Apis.MonitorJob.create({
        data: toPayload<ICreateMonitorJobReqDto>(values),
      })

      createValues.value = Object.create({})
      createVisible.value = false
      createConfirmLoading.value = false

      ElNotification.success({
        title: '通知',
        message: '新增成功',
      })

      pageInstance.value.getList()
    }
    catch {
      createConfirmLoading.value = false
    }
  }

  return {
    createVisible,
    createValues,
    createDrawerProps,
    showCreate,
    confirmCreate,
  }
}
