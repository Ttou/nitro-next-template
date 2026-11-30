import type { UploadRequestOptions } from 'element-plus'
import type { PlusDialogProps, PlusFormProps, PlusPageInstance } from 'plus-pro-components'
import type { Ref } from 'vue'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { download } from '~web/utils'

type UploadError = Parameters<UploadRequestOptions['onError']>[0]

export interface ImportFailure {
  /** Excel 行号（表头占第 1 行） */
  row: number
  reason: string
  /** 与 headers 顺序一致的原始单元格值 */
  values: string[]
}

export interface ImportRes {
  success: number
  fail: number
  headers: string[]
  items: ImportFailure[]
}

/** 导入结果弹窗中最多展示的失败条数 */
const FAILURE_PREVIEW_SIZE = 5

function escapeHtml(value: string) {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    '\'': '&#39;',
  }

  return value.replace(/[&<>"']/g, char => entities[char]!)
}

/**
 * 生成并下载失败明细 Excel
 *
 * 失败行自带原始数据，前端按导入表头回填，下载后可直接修改再导入。
 */
async function downloadFailures(res: ImportRes, title: string) {
  const { Workbook } = await import('@cj-tech-master/excelts/browser')
  const workbook = new Workbook()
  const worksheet = workbook.addWorksheet('失败明细')

  worksheet.columns = [
    { header: '行号', key: 'row', width: 10 },
    { header: '失败原因', key: 'reason', width: 40 },
    ...res.headers.map((header, index) => ({
      header,
      key: `column_${index}`,
      width: 18,
    })),
  ]

  res.items.forEach((item) => {
    const row: Record<string, unknown> = {
      row: item.row,
      reason: item.reason,
    }

    res.headers.forEach((_, index) => {
      row[`column_${index}`] = item.values[index] ?? ''
    })

    worksheet.addRow(row)
  })

  const buffer = await workbook.xlsx.writeBuffer()

  download(new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }), `${title}-失败明细.xlsx`)
}

interface UseImportParams {
  pageInstance: Ref<PlusPageInstance>
  title: string
  exportTemplateApi: () => Promise<Blob>
  importTemplateApi: (file: File) => Promise<ImportRes>
  onImported?: () => void | Promise<void>
}

export function useImport({ pageInstance, title, exportTemplateApi, importTemplateApi, onImported }: UseImportParams) {
  const importVisible = ref(false)
  const importValues = ref({})
  const exportTemplateLoading = ref(false)
  const importTemplateLoading = ref(false)

  const importDialogProps = computed<PlusDialogProps>(() => ({
    title,
    width: '600px',
    confirmLoading: unref(importTemplateLoading),
    destroyOnClose: true,
    hasFooter: false,
  }))

  const importFormProps = computed<PlusFormProps>(() => ({
    labelWidth: '120px',
    labelPosition: 'right',
    colProps: {
      span: 24,
    },
    columns: [
      {
        label: '导入模板',
        prop: 'template',
      },
      {
        label: '导入文件',
        prop: 'file',
      },
    ],
    rules: {
      file: [
        {
          required: true,
          message: '请上传文件',
          trigger: 'blur',
        },
      ],
    },
  }))

  function showImport() {
    importVisible.value = true
  }

  function exportTemplate() {
    exportTemplateLoading.value = true
    exportTemplateApi().then((res) => {
      download(res)
    }).finally(() => {
      exportTemplateLoading.value = false
    })
  }

  async function httpRequest(options: UploadRequestOptions) {
    const { file, onSuccess, onError } = options
    importTemplateLoading.value = true

    try {
      // 请求层检测到 Blob 字段会自动转成 FormData，无需手工构造
      const res = await importTemplateApi(file)

      if (res.fail > 0) {
        const preview = res.items
          .slice(0, FAILURE_PREVIEW_SIZE)
          .map(item => `第 ${item.row} 行：${escapeHtml(item.reason)}`)
          .join('<br>')
        const more = res.fail > FAILURE_PREVIEW_SIZE
          ? `<br>仅展示前 ${FAILURE_PREVIEW_SIZE} 条，共 ${res.fail} 条失败`
          : ''

        try {
          await ElMessageBox.confirm(
            `成功导入 ${res.success} 条，失败 ${res.fail} 条。<br>${preview}${more}`,
            '导入结果',
            {
              confirmButtonText: '下载失败明细',
              cancelButtonText: '关闭',
              dangerouslyUseHTMLString: true,
              type: 'warning',
            },
          )
          await downloadFailures(res, title)
        }
        catch {
          // 用户取消下载不影响导入结果
        }
      }
      else {
        ElNotification.success({
          title: '导入结果',
          message: `成功导入 ${res.success} 条记录。`,
        })
      }

      onSuccess?.(res)
      importVisible.value = false
      pageInstance.value?.getList()
      await onImported?.()
    }
    catch (error) {
      // 上传组件仅用该回调置为失败态，实际错误来自接口请求
      onError?.(error as UploadError)
    }
    finally {
      importTemplateLoading.value = false
    }
  }

  function beforeUpload(file: File) {
    const isExcel = file.type === 'application/vnd.ms-excel' || file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    if (!isExcel) {
      ElMessage.error('只能上传 Excel 文件!')
      return false
    }
    const isLt10M = file.size / 1024 / 1024 < 10
    if (!isLt10M) {
      ElMessage.error('上传文件大小不能超过 10MB!')
      return false
    }
    return true
  }

  return {
    importVisible,
    importValues,
    importDialogProps,
    importFormProps,
    importTemplateLoading,
    exportTemplateLoading,
    showImport,
    exportTemplate,
    httpRequest,
    beforeUpload,
  }
}
