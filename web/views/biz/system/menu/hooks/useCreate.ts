import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { ICreateSystemMenuReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { createSystemMenuReqSchema } from '~shared/dtos'
import { emptyPayload, toPayload, zodFormRules } from '~web/utils'

interface IUseCreateParams {
  pageInstance: Ref<PlusPageInstance>
  columns: ComputedRef<PlusColumn[]>
  getTree: () => Promise<void>
}

/**
 * 系统菜单新增抽屉：打开前刷新菜单树供上级菜单选择，提交成功后刷新列表。
 */
export function useCreate({ pageInstance, columns, getTree }: IUseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref<ICreateSystemMenuReqDto>(emptyPayload())
  const createConfirmLoading = ref(false)

  const createDrawerProps = computed(() => ({
    title: '新增菜单',
    size: '700px',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
    form: {
      labelWidth: '120px',
      labelPosition: 'right',
      columns: unref(columns),
      rules: zodFormRules(createSystemMenuReqSchema()),
    },
  }))

  /** 打开新增抽屉，并在菜单树加载完成前禁用确认按钮 */
  async function showCreate() {
    createVisible.value = true
    createConfirmLoading.value = true

    try {
      await getTree()
      createConfirmLoading.value = false
    }
    catch {
      createConfirmLoading.value = false
    }
  }

  async function confirmCreate(values: FieldValues) {
    try {
      createConfirmLoading.value = true

      await Apis.SystemMenu.create({
        data: toPayload<ICreateSystemMenuReqDto>(values),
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
