import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { UpdateSystemConfigReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { updateSystemConfigReqSchema } from '~shared/dtos'
import { emptyPayload, toPayload, zodFormRules } from '~web/utils'

interface UseUpdateParams {
  pageInstance: Ref<PlusPageInstance>
  columns: ComputedRef<PlusColumn[]>
}

/**
 * 系统参数编辑抽屉：回显行数据，提交成功后关闭并刷新列表。
 */
export function useUpdate({ pageInstance, columns }: UseUpdateParams) {
  const updateVisible = ref(false)
  const updateValues = ref<UpdateSystemConfigReqDto>(emptyPayload())
  const updateConfirmLoading = ref(false)

  const updateDrawerProps = computed(() => ({
    title: '编辑配置',
    size: '700px',
    confirmLoading: unref(updateConfirmLoading),
    destroyOnClose: true,
    form: {
      labelWidth: '120px',
      labelPosition: 'right',
      columns: unref(columns),
      rules: zodFormRules(updateSystemConfigReqSchema()),
    },
  }))

  function showUpdate(params: Partial<UpdateSystemConfigReqDto>) {
    Object.assign(updateValues.value, params)
    updateVisible.value = true
  }

  async function confirmUpdate(values: FieldValues) {
    try {
      updateConfirmLoading.value = true

      await Apis.SystemConfig.update({
        data: toPayload<UpdateSystemConfigReqDto>(values),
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
