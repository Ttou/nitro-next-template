import type { FieldValues, PlusColumn, PlusDialogProps, PlusFormProps, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { UpdateSystemMenuReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { updateSystemMenuReqSchema } from '~shared/dtos'
import { emptyPayload, toPayload, zodFormRules } from '~web/utils'

interface UseUpdateParams {
  pageInstance: Ref<PlusPageInstance>
  columns: ComputedRef<PlusColumn[]>
  getTree: () => Promise<void>
}

export function useUpdate({ pageInstance, columns, getTree }: UseUpdateParams) {
  const updateVisible = ref(false)
  const updateValues = ref<UpdateSystemMenuReqDto>(emptyPayload())
  const updateConfirmLoading = ref(false)

  const updateDialogProps = computed<PlusDialogProps>(() => ({
    title: '编辑菜单',
    width: '900px',
    confirmLoading: unref(updateConfirmLoading),
    destroyOnClose: true,
  }))

  const updateFormProps = computed<PlusFormProps>(() => ({
    labelWidth: '120px',
    labelPosition: 'right',
    colProps: {
      span: 12,
    },
    columns: unref(columns),
    rules: zodFormRules(updateSystemMenuReqSchema()),
  }))

  async function showUpdate(params: Partial<UpdateSystemMenuReqDto>) {
    Object.assign(updateValues.value, params)
    updateVisible.value = true

    try {
      await getTree()
      updateConfirmLoading.value = false
    }
    catch {
      updateConfirmLoading.value = false
    }
  }

  async function confirmUpdate(values: FieldValues) {
    try {
      updateConfirmLoading.value = true

      await Apis.SystemMenu.update({
        data: toPayload<UpdateSystemMenuReqDto>(values),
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
    updateDialogProps,
    updateFormProps,
    showUpdate,
    confirmUpdate,
  }
}
