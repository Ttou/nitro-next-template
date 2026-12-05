import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { IUpdateSystemRoleReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { updateSystemRoleReqSchema } from '~shared/dtos'
import { emptyPayload, toPayload, zodFormRules } from '~web/utils'

interface IUseUpdateParams {
  pageInstance: Ref<PlusPageInstance>
  columns: ComputedRef<PlusColumn[]>
}

/**
 * 系统角色编辑抽屉：回显时把部门对象拍平为 deptIds，提交成功后刷新列表。
 */
export function useUpdate({ pageInstance, columns }: IUseUpdateParams) {
  const updateVisible = ref(false)
  const updateValues = ref<IUpdateSystemRoleReqDto>(emptyPayload())
  const updateConfirmLoading = ref(false)

  const updateDrawerProps = computed(() => ({
    title: '编辑角色',
    size: '700px',
    confirmLoading: unref(updateConfirmLoading),
    destroyOnClose: true,
    form: {
      labelWidth: '120px',
      labelPosition: 'right',
      columns: unref(columns),
      rules: zodFormRules(updateSystemRoleReqSchema()),
    },
  }))

  /** 打开编辑抽屉并回显：depts 仅保留 id 提交，避免回传完整部门对象 */
  function showUpdate(row: Partial<IUpdateSystemRoleReqDto> & { depts?: { id: string }[] }) {
    const { depts = [], ...rest } = row

    Object.assign(updateValues.value, {
      ...rest,
      deptIds: depts.map(item => item.id),
    })
    updateVisible.value = true
  }

  async function confirmUpdate(values: FieldValues) {
    try {
      updateConfirmLoading.value = true

      await Apis.SystemRole.update({
        data: toPayload<IUpdateSystemRoleReqDto>(values),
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
