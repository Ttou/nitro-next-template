import type { PlusPageInstance } from 'plus-pro-components'
import type { ComputedRef, Ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { unref } from 'vue'
import { download, getSearchParams } from '~web/utils'

interface IUseExportParams {
  pageInstance: Ref<PlusPageInstance>
  dictType: ComputedRef<string>
}

/**
 * 字典数据导出：按当前字典类型与筛选条件请求 blob 并下载。
 */
export function useExport({ pageInstance, dictType }: IUseExportParams) {
  function confirmExport() {
    ElMessageBox.confirm('确定要导出吗？', {
      type: 'warning',
      title: '提示',
    })
      .then(async () => {
        const searchParams = getSearchParams(pageInstance.value)

        const res = await Apis.SystemDictData.export({
          responseType: 'blob',
          data: {
            ...searchParams,
            dictType: unref(dictType),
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
