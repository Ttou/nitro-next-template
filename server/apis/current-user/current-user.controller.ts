/**
 * 当前用户通知公告 SSE 推送接口；其余接口已迁移至 nitro h3 路由。
 */
import type { MessageEvent } from '@nestjs/common'
import type { Observable } from 'rxjs'
import { Controller, Sse } from '@nestjs/common'
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger'
import { NoticeStreamService } from '../system/notice/notice-stream.service'

@ApiTags('当前用户接口')
@ApiBearerAuth()
@Controller()
/** 当前用户自助服务接口，用户身份一律取自登录态而非请求参数 */
export class CurrentUserController {
  constructor(
    private noticeStreamService: NoticeStreamService,
  ) {}

  /** SSE 长连接，持续推送当前用户的通知事件；不参与 OpenAPI 文档生成 */
  @ApiExcludeEndpoint()
  @Sse('notice-stream')
  noticeStream(): Observable<MessageEvent> {
    return this.noticeStreamService.stream()
  }
}
