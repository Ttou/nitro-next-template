import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { ICreateSystemDictDataReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { createSystemDictDataReqSchema } from '~shared/dtos'
import { toPayload, zodFormRules } from '~web/utils'

interface IUseCreateParams {
  pageInstance: Ref<PlusPageInstance>
  dictType: ComputedRef<string>
  columns: ComputedRef<PlusColumn[]>
}

/**
 * 字典数据新增抽屉：提交时自动补上当前字典类型 dictType，成功后刷新列表。
 */
export function useCreate({ pageInstance, dictType, columns }: IUseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref({})
  const createConfirmLoading = ref(false)

  const createDrawerProps = computed(() => ({
    title: '新增字典数据',
    size: '700px',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
    form: {
      labelWidth: '120px',
      labelPosition: 'right',
      columns: unref(columns),
      rules: zodFormRules(createSystemDictDataReqSchema()),
    },
  }))

  function showCreate() {
    createVisible.value = true
  }

  async function confirmCreate(values: FieldValues) {
    try {
      createConfirmLoading.value = true

      await Apis.SystemDictData.create({
        data: toPayload<ICreateSystemDictDataReqDto>({
          ...values,
          dictType: unref(dictType),
        }),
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
