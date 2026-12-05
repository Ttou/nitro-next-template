import type { PlusPageInstance } from 'plus-pro-components'
import type { Ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { download, getSearchParams } from '~web/utils'

interface IUseExportParams {
  pageInstance: Ref<PlusPageInstance>
}

/**
 * 系统部门导出：按当前筛选条件请求 blob 并触发下载（部门无分页参数）。
 */
export function useExport({ pageInstance }: IUseExportParams) {
  function confirmExport() {
    ElMessageBox.confirm('确定要导出吗？', {
      type: 'warning',
      title: '提示',
    })
      .then(async () => {
        const res = await Apis.SystemDept.export({
          responseType: 'blob',
          data: getSearchParams(pageInstance.value),
        })

        download(res)
      })
      .catch(() => {})
  }

  return {
    confirmExport,
  }
}
