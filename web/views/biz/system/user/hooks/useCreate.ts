import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { ICreateSystemUserReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { createSystemUserReqSchema } from '~shared/dtos'
import { emptyPayload, toPayload, zodFormRules } from '~web/utils'

interface IUseCreateParams {
  pageInstance: Ref<PlusPageInstance>
  columns: ComputedRef<PlusColumn[]>
}

/**
 * 系统用户新增弹窗：根据后端 DTO 生成表单校验规则，提交成功后关闭弹窗并刷新列表。
 */
export function useCreate({ pageInstance, columns }: IUseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref<ICreateSystemUserReqDto>(emptyPayload())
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

  /** 提交新增表单：转换 DTO 后请求创建接口，失败时保留弹窗供用户修改 */
  async function confirmCreate(values: FieldValues) {
    try {
      createConfirmLoading.value = true

      await Apis.SystemUser.create({
        data: toPayload<ICreateSystemUserReqDto>(values),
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
