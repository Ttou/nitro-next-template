import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { UpdateMonitorJobReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { UpdateMonitorJobReqDto as UpdateMonitorJobDto } from '~shared/dtos'
import { emptyPayload, toPayload, validatorFormRules } from '~web/utils'

interface IUseUpdateParams {
  pageInstance: Ref<PlusPageInstance>
  columns: ComputedRef<PlusColumn[]>
}

/** 定时任务编辑抽屉：jobKey 不可修改，提交成功后关闭并刷新列表 */
export function useUpdate({ pageInstance, columns }: IUseUpdateParams) {
  const updateVisible = ref(false)
  const updateValues = ref<UpdateMonitorJobReqDto>(emptyPayload())
  const updateConfirmLoading = ref(false)

  const updateDrawerProps = computed(() => ({
    title: '编辑任务',
    size: 'min(900px, 96vw)',
    confirmLoading: unref(updateConfirmLoading),
    destroyOnClose: true,
    form: {
      labelWidth: '120px',
      labelPosition: 'right',
      columns: unref(columns),
      rules: validatorFormRules(UpdateMonitorJobDto),
    },
  }))

  function showUpdate(params: Partial<UpdateMonitorJobReqDto>) {
    Object.assign(updateValues.value, params)
    updateVisible.value = true
  }

  async function confirmUpdate(values: FieldValues) {
    try {
      updateConfirmLoading.value = true

      await Apis.MonitorJob.update({
        data: toPayload<UpdateMonitorJobReqDto>(values),
      })

      updateValues.value = Object.create({})
      updateVisible.value = false
      updateConfirmLoading.value = false

      ElNotification.success({
        title: '通知',
        message: '编辑成功',
      })

      pageInstance.value.getList()
    }
    catch {
      updateConfirmLoading.value = false
    }
  }

  return {
    updateVisible,
    updateValues,
    updateDrawerProps,
    showUpdate,
    confirmUpdate,
  }
}
