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
const { count } = useApprovalTodo()
const visible = computed(() => hasPermission(PermissionEnum.APPROVAL_TODO_FIND_PAGE))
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
</template>

<style scoped>
.approval-todo-badge {
  display: inline-flex;
  align-items: center;
  margin-right: 8px;
}

.approval-todo-badge :deep(.el-badge__content) {
  pointer-events: none;
}
</style>
