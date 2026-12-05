import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { ICreateSystemDeptReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { createSystemDeptReqSchema } from '~shared/dtos'
import { toPayload, zodFormRules } from '~web/utils'

interface IUseCreateParams {
  pageInstance: Ref<PlusPageInstance>
  columns: ComputedRef<PlusColumn[]>
  getDeptTree: () => Promise<void>
}

/**
 * 系统部门新增抽屉：打开前先拉取部门树作为上级选项，提交成功后刷新列表。
 */
export function useCreate({ pageInstance, columns, getDeptTree }: IUseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref({})
  const createConfirmLoading = ref(false)

  const createDrawerProps = computed(() => ({
    title: '新增部门',
    size: '700px',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
    form: {
      labelWidth: '120px',
      labelPosition: 'right',
      columns: unref(columns),
      rules: zodFormRules(createSystemDeptReqSchema()),
    },
  }))

  /** 打开新增抽屉，并等待部门树加载完成再放开确认按钮，避免上级部门下拉为空 */
  async function showCreate() {
    createVisible.value = true
    createConfirmLoading.value = true

    try {
      await getDeptTree()
      createConfirmLoading.value = false
    }
    catch {
      createConfirmLoading.value = false
    }
  }

  async function confirmCreate(values: FieldValues) {
    try {
      createConfirmLoading.value = true

      await Apis.SystemDept.create({
        data: toPayload<ICreateSystemDeptReqDto>(values),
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
