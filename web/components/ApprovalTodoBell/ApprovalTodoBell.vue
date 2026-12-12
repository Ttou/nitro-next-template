<script setup lang="ts">
/**
 * 待办入口：顶栏图标 + 角标，点击进入「待我审批」。
 *
 * 角标数量由 `useApprovalTodo` 维护：进页面拉一次，之后跟随 SSE 信号刷新；
 * 没有待办权限时整块不渲染，也不建立长连接。
 */
import { Icon } from '@iconify/vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { PermissionEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { useApprovalTodo } from '~web/hooks'

defineOptions({
  name: 'ApprovalTodoBell',
})

const router = useRouter()
const { count, ccUnreadCount } = useApprovalTodo()
const visible = computed(() => hasPermission(PermissionEnum.APPROVAL_TODO_FIND_PAGE))
const ccVisible = computed(() => hasPermission(PermissionEnum.APPROVAL_CC_FIND_PAGE))
</script>

<template>
  <el-tooltip v-if="visible" content="待我审批" placement="bottom">
    <el-badge
      :value="count"
      :max="99"
      :hidden="count === 0"
      class="approval-todo-badge"
    >
      <el-button text circle @click="router.push('/approval/todo')">
        <Icon icon="ep:document-checked" />
      </el-button>
    </el-badge>
  </el-tooltip>
  <el-tooltip v-if="ccVisible" content="抄送我的" placement="bottom">
    <el-badge
      :value="ccUnreadCount"
      :max="99"
      :hidden="ccUnreadCount === 0"
      class="approval-todo-badge"
    >
      <el-button text circle @click="router.push('/approval/cc')">
        <Icon icon="ep:message" />
      </el-button>
    </el-badge>
  </el-tooltip>
</template>

<style scoped>
.approval-todo-badge {
  /* 顶栏空间有限：角标比 Element Plus 默认尺寸更小 */
  --el-badge-font-size: 10px;
  --el-badge-size: 16px;
  --el-badge-padding: 4px;

  /* 圆角随高度同步减半，避免缩小后变成椭圆 */
  --el-badge-radius: 8px;

  display: inline-flex;
  align-items: center;
  margin-right: 8px;
}

.approval-todo-badge :deep(.el-badge__content) {
  pointer-events: none;

  /* 与通知铃铛一致：贴在图标右上角，而不是浮在按钮顶部 */
  top: 6px;
  right: 10px;

  /* 单数字也保持与高度一致的宽度，配合 8px 圆角才是正圆 */
  box-sizing: border-box;
  min-width: var(--el-badge-size);
}
</style>
