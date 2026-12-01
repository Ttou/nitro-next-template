import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { CreateSystemConfigReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { createSystemConfigReqSchema } from '~shared/dtos'
import { emptyPayload, toPayload, zodFormRules } from '~web/utils'

interface UseCreateParams {
  pageInstance: Ref<PlusPageInstance>
  columns: ComputedRef<PlusColumn[]>
}

/**
 * 系统参数新增抽屉：提交成功后关闭并刷新列表。
 */
export function useCreate({ pageInstance, columns }: UseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref<CreateSystemConfigReqDto>(emptyPayload())
  const createConfirmLoading = ref(false)

  const createDrawerProps = computed(() => ({
    title: '新增配置',
    size: '700px',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
    form: {
      labelWidth: '120px',
      labelPosition: 'right',
      columns: unref(columns),
      rules: zodFormRules(createSystemConfigReqSchema()),
    },
  }))

  function showCreate() {
    createVisible.value = true
  }

  async function confirmCreate(values: FieldValues) {
    try {
      createConfirmLoading.value = true

      await Apis.SystemConfig.create({
        data: toPayload<CreateSystemConfigReqDto>(values),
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
