import type { FieldValues, PlusDialogProps, PlusFormProps, PlusPageInstance } from 'plus-pro-components'
import type { Ref } from 'vue'
import type { IResetSystemUserPasswordReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { resetSystemUserPasswordReqSchema } from '~shared/dtos'
import { zodFormRules } from '~web/utils'

interface IUseResetPasswordParams {
  pageInstance: Ref<PlusPageInstance>
}

/**
 * 系统用户重置密码：独立弹窗只收集新密码，提交成功后刷新列表。
 */
export function useResetPassword({ pageInstance }: IUseResetPasswordParams) {
  const resetVisible = ref(false)
  const resetValues = ref<Partial<IResetSystemUserPasswordReqDto>>({})
  const resetConfirmLoading = ref(false)

  const resetDialogProps = computed<PlusDialogProps>(() => ({
    title: '重置密码',
    width: '480px',
    confirmLoading: unref(resetConfirmLoading),
    destroyOnClose: true,
  }))

  const resetFormProps = computed<PlusFormProps>(() => ({
    labelWidth: '100px',
    labelPosition: 'right',
    columns: [
      {
        label: '新密码',
        prop: 'password',
        fieldProps: {
          type: 'password',
          showPassword: true,
          autocomplete: 'new-password',
        },
      },
    ],
    rules: zodFormRules(resetSystemUserPasswordReqSchema()),
  }))

  function showReset(row: { id: string }) {
    resetValues.value = { id: row.id, password: '' }
    resetVisible.value = true
  }

  async function confirmReset(values: FieldValues) {
    try {
      resetConfirmLoading.value = true

      await Apis.SystemUser.resetPassword({
        data: {
          id: resetValues.value.id!,
          password: values.password as string,
        },
      })

      resetValues.value = Object.create({})
      resetVisible.value = false
      resetConfirmLoading.value = false

      ElNotification.success({
        title: '通知',
        message: '重置密码成功',
      })

      pageInstance.value.getList()
    }
    catch {
      resetConfirmLoading.value = false
    }
  }

  return {
    resetVisible,
    resetValues,
    resetDialogProps,
    resetFormProps,
    showReset,
    confirmReset,
  }
}
