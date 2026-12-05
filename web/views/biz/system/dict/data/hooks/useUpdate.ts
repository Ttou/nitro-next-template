import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { IUpdateSystemDictDataReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { updateSystemDictDataReqSchema } from '~shared/dtos'
import { toPayload, zodFormRules } from '~web/utils'

interface IUseUpdateParams {
  pageInstance: Ref<PlusPageInstance>
  dictType: ComputedRef<string>
  columns: ComputedRef<PlusColumn[]>
}

/**
 * 字典数据编辑抽屉：回显行数据，提交时补上当前字典类型，成功后刷新列表。
 */
export function useUpdate({ pageInstance, dictType, columns }: IUseUpdateParams) {
  const updateVisible = ref(false)
  const updateValues = ref({})
  const updateConfirmLoading = ref(false)

  const updateDrawerProps = computed(() => ({
    title: '编辑字典数据',
    size: '700px',
    confirmLoading: unref(updateConfirmLoading),
    destroyOnClose: true,
    form: {
      labelWidth: '120px',
      labelPosition: 'right',
      columns: unref(columns),
      rules: zodFormRules(updateSystemDictDataReqSchema()),
    },
  }))

  function showUpdate(params: Partial<IUpdateSystemDictDataReqDto>) {
    Object.assign(updateValues.value, params)
    updateVisible.value = true
  }

  async function confirmUpdate(values: FieldValues) {
    try {
      updateConfirmLoading.value = true

      await Apis.SystemDictData.update({
        data: toPayload<IUpdateSystemDictDataReqDto>({
          ...values,
          dictType: unref(dictType),
        }),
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
