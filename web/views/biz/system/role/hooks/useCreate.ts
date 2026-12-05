import type { FieldValues, PlusColumn, PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { ICreateSystemRoleReqDto } from '~web/apis/globals'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { createSystemRoleReqSchema } from '~shared/dtos'
import { DataScopeEnum } from '~shared/enums'
import { toPayload, zodFormRules } from '~web/utils'

interface IUseCreateParams {
  pageInstance: Ref<PlusPageInstance>
  columns: ComputedRef<PlusColumn[]>
}

/**
 * 系统角色新增抽屉：默认数据范围为「全部」，提交成功后刷新列表。
 */
export function useCreate({ pageInstance, columns }: IUseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref({})
  const createConfirmLoading = ref(false)

  const createDrawerProps = computed(() => ({
    title: '新增角色',
    size: '700px',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
    form: {
      labelWidth: '120px',
      labelPosition: 'right',
      columns: unref(columns),
      rules: zodFormRules(createSystemRoleReqSchema()),
    },
  }))

  /** 打开新增抽屉，并把数据范围预置为「全部」，避免用户漏选导致权限为空 */
  function showCreate() {
    createValues.value = { dataScope: DataScopeEnum.ALL }
    createVisible.value = true
  }

  async function confirmCreate(values: FieldValues) {
    try {
      createConfirmLoading.value = true

      await Apis.SystemRole.create({
        data: toPayload<ICreateSystemRoleReqDto>(values),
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
