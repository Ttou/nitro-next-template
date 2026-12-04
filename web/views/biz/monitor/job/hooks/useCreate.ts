import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { CreateMonitorJobReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { createMonitorJobReqSchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'
import { emptyPayload, toPayload, zodFormRules } from '~web/utils'

interface UseCreateParams {
  pageInstance: Ref<PlusPageInstance>
  columns: ComputedRef<PlusColumn[]>
}

/** 定时任务新增抽屉：默认启用，提交成功后关闭并刷新列表 */
export function useCreate({ pageInstance, columns }: UseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref<CreateMonitorJobReqDto>({
    ...emptyPayload<CreateMonitorJobReqDto>(),
    isAvailable: YesOrNoEnum.YES,
  })
  const createConfirmLoading = ref(false)

  const createDrawerProps = computed(() => ({
    title: '新增任务',
    size: '700px',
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
      ...emptyPayload<CreateMonitorJobReqDto>(),
      isAvailable: YesOrNoEnum.YES,
    }
    createVisible.value = true
  }

  async function confirmCreate(values: FieldValues) {
    try {
      createConfirmLoading.value = true

      await Apis.MonitorJob.create({
        data: toPayload<CreateMonitorJobReqDto>(values),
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
