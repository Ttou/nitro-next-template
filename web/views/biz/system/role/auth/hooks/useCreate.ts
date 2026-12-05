import type { PlusDialogProps, PlusPageInstance, PlusPageProps } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import type { IFindUnallocatedUserPageForRoleReqDto } from '~web/apis/globals'
import { ElMessage } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { YesOrNoEnum } from '~shared/enums'
import { toPayload } from '~web/utils'

interface IUseCreateParams {
  pageInstance: Ref<PlusPageInstance>
  id: ComputedRef<string>
}

/**
 * 角色授权用户：分页选择未授权用户并批量授权，成功后刷新角色列表。
 */
export function useCreate({ pageInstance, id }: IUseCreateParams) {
  const createVisible = ref(false)
  const createConfirmLoading = ref(false)
  const createSelectedIds = ref<string[]>([])

  const createDialogProps = computed<PlusDialogProps>(() => ({
    title: '添加授权',
    width: '1200px',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
  }))
  const createPageProps = computed<PlusPageProps>(() => ({
    columns: [
      {
        label: '账号',
        prop: 'userName',
        tableColumnProps: {
          align: 'center',
        },
      },
      {
        label: '昵称',
        prop: 'nickName',
        tableColumnProps: {
          align: 'center',
        },
      },
      {
        label: '手机',
        prop: 'phone',
        hideInSearch: true,
        tableColumnProps: {
          align: 'center',
        },
      },
      {
        label: '邮箱',
        prop: 'email',
        hideInSearch: true,
        tableColumnProps: {
          align: 'center',
        },
      },
      {
        label: '是否可用',
        prop: 'isAvailable',
        valueType: 'select',
        options: YesOrNoEnum.items,
        hideInSearch: true,
        tableColumnProps: {
          align: 'center',
        },
      },
    ],
    search: {
      showNumber: 3,
    },
    table: {
      isSelection: true,
      onSelectionChange: (data: any[]) => {
        createSelectedIds.value = Array.from(data, item => item.id)
      },
    },
    request: async (params) => {
      return await Apis.SystemRoleAuth.findUnallocatedUserPage({
        data: toPayload<IFindUnallocatedUserPageForRoleReqDto>({
          id: unref(id),
          ...params,
        }),
      })
    },
    searchCardProps: {
      shadow: 'never',
    },
    tableCardProps: {
      shadow: 'never',
    },
  }))

  function showCreate() {
    createVisible.value = true
  }

  /** 提交授权：未选择用户时提示并中断，成功后关闭弹窗并刷新列表 */
  async function confirmCreate() {
    if (createSelectedIds.value.length === 0) {
      ElMessage.error('请选择要授权的用户')
      return
    }

    try {
      createConfirmLoading.value = true

      await Apis.SystemRoleAuth.allocateUser({
        data: {
          id: unref(id),
          ids: unref(createSelectedIds),
        },
      })

      createConfirmLoading.value = false
      createVisible.value = false
      pageInstance.value.getList()
    }
    catch {
      createConfirmLoading.value = false
    }
  }

  return {
    createVisible,
    createDialogProps,
    createPageProps,
    showCreate,
    confirmCreate,
  }
}
