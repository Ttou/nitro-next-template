import type { PlusPageInstance } from 'plus-pro-components'
import type { Ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { download, getPageParams, getSearchParams } from '~web/utils'

interface IUseExportParams {
  pageInstance: Ref<PlusPageInstance>
}

/**
 * 系统参数导出：合并当前筛选与分页条件请求 blob 并下载。
 */
export function useExport({ pageInstance }: IUseExportParams) {
  function confirmExport() {
    ElMessageBox.confirm('确定要导出吗？', {
      type: 'warning',
      title: '提示',
    })
      .then(async () => {
        const searchParams = getSearchParams(pageInstance.value)
        const pageParams = getPageParams(pageInstance.value)

        const res = await Apis.SystemConfig.export({
          responseType: 'blob',
          data: {
            ...searchParams,
            ...pageParams,
          },
        })

        download(res)
      })
      .catch(() => {})
  }

  return {
    confirmExport,
  }
}
