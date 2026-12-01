import { Module } from '@nestjs/common'
import { NoticeStreamModule } from './notice-stream.module'
import { SystemNoticeController } from './notice.controller'
import { SystemNoticeService } from './notice.service'

/**
 * 通知公告模块：注册公告控制器与服务，并依赖事件流模块广播变更
 */
@Module({
  imports: [NoticeStreamModule],
  controllers: [SystemNoticeController],
  providers: [SystemNoticeService],
})
export class SystemNoticeModule {}
