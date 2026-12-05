import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { IFindSystemUserPageResDto, IUpdateSystemUserReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { updateSystemUserReqSchema } from '~shared/dtos'
import { emptyPayload, toPayload, zodFormRules } from '~web/utils'

interface IUseUpdateParams {
  pageInstance: Ref<PlusPageInstance>
  columns: ComputedRef<PlusColumn[]>
}

/**
 * 系统用户编辑弹窗：回显行数据时把角色、部门、岗位对象拍平为 id 数组，提交成功后刷新列表。
 */
export function useUpdate({ pageInstance, columns }: IUseUpdateParams) {
  const updateVisible = ref(false)
  const updateValues = ref<IUpdateSystemUserReqDto>(emptyPayload())
  const updateConfirmLoading = ref(false)

  const updateDrawerProps = computed(() => ({
    title: '编辑用户',
    size: '640px',
    confirmLoading: unref(updateConfirmLoading),
    destroyOnClose: true,
    form: {
      labelWidth: '120px',
      labelPosition: 'right',
      columns: unref(columns),
      rules: zodFormRules(updateSystemUserReqSchema()),
    },
  }))

  /** 打开编辑弹窗并回显：关联字段仅保留 id，避免把完整对象提交回后端 */
  function showUpdate(row: IFindSystemUserPageResDto['data'][number]) {
    const { roles, depts, posts, ...rest } = row

    Object.assign(updateValues.value, {
      ...rest,
      roleIds: roles.map(item => item.id),
      deptIds: depts.map(item => item.id),
      postIds: posts.map(item => item.id),
    })
    updateVisible.value = true
  }

  async function confirmUpdate(values: FieldValues) {
    try {
      updateConfirmLoading.value = true

      await Apis.SystemUser.update({
        data: toPayload<IUpdateSystemUserReqDto>(values),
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
