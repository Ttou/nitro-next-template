import { onMounted, ref } from 'vue'
import { PermissionEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { useSseStream } from './useSseStream'

/**
 * 待我审批数量
 *
 * 首次挂载时拉一次，之后由 `approval/stream` 推送变更信号触发刷新；
 * 没有待办权限时不建立连接，避免无谓的长连接。
 */
export function useApprovalTodo() {
  const count = ref(0)
  const ccUnreadCount = ref(0)

  async function refresh() {
    try {
      const result = await Apis.ApprovalInstance.todoCount()

      count.value = result.count
      ccUnreadCount.value = result.ccUnreadCount
    }
    catch {
      // 错误提示由请求拦截器统一处理
    }
  }

  useSseStream({
    url: '/api/approval/stream',
    enabled: () => hasPermission(PermissionEnum.APPROVAL_TODO_FIND_PAGE),
    onEvent: refresh,
  })

  onMounted(refresh)

  return { count, ccUnreadCount, refresh }
}
