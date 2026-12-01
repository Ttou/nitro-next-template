import { Module } from '@nestjs/common'
import { NoticeStreamService } from './notice-stream.service'

/**
 * 通知公告事件流模块：对外导出 NoticeStreamService 供写入侧发布、订阅侧消费
 */
@Module({
  providers: [NoticeStreamService],
  exports: [NoticeStreamService],
})
export class NoticeStreamModule {}
