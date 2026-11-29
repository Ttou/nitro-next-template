import type { PlusPageInstance } from 'plus-pro-components'
import type { Ref } from 'vue'
import { ElNotification } from 'element-plus'
import { ref } from 'vue'
import { YesOrNoEnum } from '~shared/enums'

interface UseToggleAvailableParams {
  pageInstance: Ref<PlusPageInstance>
}

interface ToggleAvailableParams {
  row: { id: string, isAvailable: string }
  value: boolean
}

export function useToggleAvailable({ pageInstance }: UseToggleAvailableParams) {
  const togglingId = ref('')

  async function toggleAvailable({ row, value }: ToggleAvailableParams) {
    const previous = row.isAvailable
    const next = value ? YesOrNoEnum.YES : YesOrNoEnum.NO

    togglingId.value = row.id
    row.isAvailable = next

    try {
      await Apis.SystemUser.updateAvailable({
        data: { id: row.id, isAvailable: next },
      })

      ElNotification.success({
        title: '通知',
        message: value ? '启用成功' : '禁用成功',
      })

      await pageInstance.value.getList()
    }
    catch {
      row.isAvailable = previous
    }
    finally {
      togglingId.value = ''
    }
  }

  return {
    togglingId,
    toggleAvailable,
  }
}
