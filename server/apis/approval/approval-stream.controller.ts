import type { MessageEvent } from '@nestjs/common'
import type { Observable } from 'rxjs'
import { Controller, Sse } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { ContextService } from '~server/modules/context'
import { PermissionEnum } from '~shared/enums'
import { ApprovalStreamService } from './approval-stream.service'

/**
 * 审批待办推送接口：SSE 长连接，仅在待办发生变化时下发一次刷新信号。
 *
 * 与通知公告的 `notice-stream` 同构：客户端用 fetch 携带 `Authorization` 读取事件流，
 * 收到信号后重新拉取 `todo/count`，不依赖推送内容本身。
 */
@ApiExcludeController()
@Controller()
export class ApprovalStreamController {
  constructor(
    private readonly streamService: ApprovalStreamService,
    private readonly contextService: ContextService,
  ) {}

  @XltCheckPermission(PermissionEnum.APPROVAL_TODO_FIND_PAGE)
  @Sse('stream')
  stream(): Observable<MessageEvent> {
    return this.streamService.streamFor(this.contextService.getCurrentUser().id)
  }
}
