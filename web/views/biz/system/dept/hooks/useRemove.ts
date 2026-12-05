import type { PlusPageInstance } from 'plus-pro-components'
import type { Ref } from 'vue'
import { ElNotification } from 'element-plus'

interface IUseRemoveParams {
  pageInstance: Ref<PlusPageInstance>
}

/**
 * 系统部门删除：调用删除接口并刷新列表，删除前的确认由页面负责。
 */
export function useRemove({ pageInstance }: IUseRemoveParams) {
  function confirmRemove(ids: string[]) {
    Apis.SystemDept.remove({
      data: { ids },
    })
      .then(() => {
        ElNotification.success({
          title: '通知',
          message: '删除成功',
        })
        pageInstance.value?.getList()
      })
  }

  return {
    confirmRemove,
  }
}
