import type { PlusPageInstance } from 'plus-pro-components'
import type { Ref } from 'vue'
import { ElNotification } from 'element-plus'
import { ref } from 'vue'
import { YesOrNoEnum } from '~shared/enums'

interface IUseToggleAvailableParams {
  pageInstance: Ref<PlusPageInstance>
}

interface IToggleAvailableParams {
  row: { id: string, isAvailable: string }
  value: boolean
}

/**
 * 系统用户启用/禁用开关：先乐观更新行状态，请求失败时回滚，成功后刷新列表。
 */
export function useToggleAvailable({ pageInstance }: IUseToggleAvailableParams) {
  const togglingId = ref('')

  /** 切换可用状态，togglingId 用于按行控制开关 loading，避免并发点击 */
  async function toggleAvailable({ row, value }: IToggleAvailableParams) {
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
