import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { CreateSystemUserReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { createSystemUserReqSchema } from '~shared/dtos'
import { emptyPayload, toPayload, zodFormRules } from '~web/utils'

interface UseCreateParams {
  pageInstance: Ref<PlusPageInstance>
  columns: ComputedRef<PlusColumn[]>
}

export function useCreate({ pageInstance, columns }: UseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref<CreateSystemUserReqDto>(emptyPayload())
  const createConfirmLoading = ref(false)

  const createDrawerProps = computed(() => ({
    title: '新增用户',
    size: '640px',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
    form: {
      labelWidth: '120px',
      labelPosition: 'right',
      columns: unref(columns),
      rules: zodFormRules(createSystemUserReqSchema()),
    },
  }))

  async function showCreate() {
    createVisible.value = true
  }

  async function confirmCreate(values: FieldValues) {
    try {
      createConfirmLoading.value = true

      await Apis.SystemUser.create({
        data: toPayload<CreateSystemUserReqDto>(values),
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
