import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { IUpdateSystemMenuReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { updateSystemMenuReqSchema } from '~shared/dtos'
import { emptyPayload, toPayload, zodFormRules } from '~web/utils'

interface IUseUpdateParams {
  pageInstance: Ref<PlusPageInstance>
  columns: ComputedRef<PlusColumn[]>
  getTree: () => Promise<void>
}

/**
 * 系统菜单编辑抽屉：回显行数据并刷新菜单树，提交成功后刷新列表。
 */
export function useUpdate({ pageInstance, columns, getTree }: IUseUpdateParams) {
  const updateVisible = ref(false)
  const updateValues = ref<IUpdateSystemMenuReqDto>(emptyPayload())
  const updateConfirmLoading = ref(false)

  const updateDrawerProps = computed(() => ({
    title: '编辑菜单',
    size: '700px',
    confirmLoading: unref(updateConfirmLoading),
    destroyOnClose: true,
    form: {
      labelWidth: '120px',
      labelPosition: 'right',
      columns: unref(columns),
      rules: zodFormRules(updateSystemMenuReqSchema()),
    },
  }))

  /** 打开编辑抽屉并回显，等待菜单树加载完成后再放开确认按钮 */
  async function showUpdate(params: Partial<IUpdateSystemMenuReqDto>) {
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
        data: toPayload<IUpdateSystemMenuReqDto>(values),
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
