import type { PlusPageInstance } from 'plus-pro-components'
import type { Ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { download, getSearchParams } from '~web/utils'

interface UseExportParams {
  pageInstance: Ref<PlusPageInstance>
}

export function useExport({ pageInstance }: UseExportParams) {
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
