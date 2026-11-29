import type { PlusPageInstance } from 'plus-pro-components'
import type { Ref } from 'vue'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { download, getPageParams, getSearchParams } from '~web/utils'

interface LogOperationApis {
  remove: (options: { data: { ids: string[] } }) => Promise<unknown>
  clear: () => Promise<unknown>
  export: (options: { responseType: 'blob', data: Record<string, any> }) => Promise<Blob | Response>
}

interface UseLogOperationsParams {
  apis: LogOperationApis
  pageInstance: Ref<PlusPageInstance>
  selectedIds: Ref<string[]>
  buildParams: (params: Record<string, any>) => Record<string, any>
}

export function useLogOperations({ apis, pageInstance, selectedIds, buildParams }: UseLogOperationsParams) {
  function remove(ids: string[]) {
    apis.remove({
      data: { ids },
    })
      .then(() => {
        ElNotification.success({
          title: '通知',
          message: '删除成功',
        })
        pageInstance.value.getList()
      })
  }

  function confirmRemove() {
    if (!selectedIds.value.length) {
      ElMessage.warning('请选择要删除的数据')
      return
    }

    ElMessageBox.confirm('确定删除选中的日志吗？', {
      type: 'warning',
      title: '提示',
    })
      .then(() => {
        remove([...selectedIds.value])
      })
      .catch(() => {})
  }

  function confirmClear() {
    ElMessageBox.confirm('确定清空全部日志吗？清空后不可恢复', {
      type: 'warning',
      title: '提示',
    })
      .then(async () => {
        await apis.clear()
        ElNotification.success({
          title: '通知',
          message: '清空成功',
        })
        pageInstance.value.getList()
      })
      .catch(() => {})
  }

  function confirmExport() {
    ElMessageBox.confirm('确定要导出吗？', {
      type: 'warning',
      title: '提示',
    })
      .then(async () => {
        const params = buildParams({
          ...getSearchParams(pageInstance.value),
          ...getPageParams(pageInstance.value),
        })

        const res = await apis.export({
          responseType: 'blob',
          data: params,
        })

        download(res)
      })
      .catch(() => {})
  }

  return {
    remove,
    confirmRemove,
    confirmClear,
    confirmExport,
  }
}
