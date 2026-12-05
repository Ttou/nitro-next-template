<script setup lang="ts">
/**
 * 修改密码抽屉
 *
 * 表单规则直接由服务端 DTO 生成，含「两次密码不一致」的对象级校验；
 * 修改成功后提示并注销当前登录，强制用户用新密码重新登录。
 */
import type { FieldValues, PlusDrawerFormProps } from 'plus-pro-components'
import type { IUpdateCurrentUserPasswordReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { updateCurrentUserPasswordReqSchema } from '~shared/dtos'
import { useUserStore } from '~web/store'
import { toPayload, zodFormRules } from '~web/utils'

defineOptions({
  name: 'UpdatePassword',
})

const visible = ref(false)
const formModel = ref<FieldValues>({})
const confirmLoading = ref(false)
const userStore = useUserStore()

/** 直接复用服务端 DTO，包含 refine 的「两次密码不一致」校验 */
const formRules = zodFormRules(updateCurrentUserPasswordReqSchema(), {
  model: () => formModel.value,
})

const drawerProps = computed<PlusDrawerFormProps>(() => {
  return {
    title: '修改密码',
    confirmLoading: unref(confirmLoading),
    width: '600px',
    form: {
      labelWidth: 120,
      labelPosition: 'right',
      columns: [
        {
          label: '旧密码',
          prop: 'oldPassword',
          fieldProps: {
            type: 'password',
            showPassword: true,
          },
        },
        {
          label: '新密码',
          prop: 'newPassword',
          fieldProps: {
            type: 'password',
            showPassword: true,
          },
        },
        {
          label: '确认密码',
          prop: 'confirmPassword',
          fieldProps: {
            type: 'password',
            showPassword: true,
          },
        },
      ],
      rules: formRules,
    },
  }
})

/** 打开抽屉 */
function open() {
  visible.value = true
}

async function handleConfirm(values: FieldValues) {
  try {
    confirmLoading.value = true

    await Apis.CurrentUser.updatePassword({
      data: toPayload<IUpdateCurrentUserPasswordReqDto>(values),
    })

    formModel.value = Object.create({})
    visible.value = false
    confirmLoading.value = false

    ElNotification.success({
      title: '通知',
      message: '修改成功，请重新登录',
      onClose: async () => {
        await userStore.logout()
      },
    })
  }
  catch {
    confirmLoading.value = false
  }
}

defineExpose({
  open,
})
</script>

<template>
  <plus-drawer-form
    v-model:visible="visible"
    v-model="formModel"
    v-bind="drawerProps"
    @confirm="handleConfirm"
  />
</template>
