import { defineHandler } from 'nitro/h3'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { jobTaskOptions } from '~server/modules/job/job-tasks'
import { findMonitorJobTaskOptionsResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 可调度的内置任务处理器选项 */
export default defineHandler({
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_JOB_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorJob_findTaskOptions',
      tags: ['MonitorJob'],
      summary: '查询定时任务处理器选项',
      responses: openAPIResponses(findMonitorJobTaskOptionsResSchema()),
    },
  },
  handler() {
    return jobTaskOptions()
  },
})
