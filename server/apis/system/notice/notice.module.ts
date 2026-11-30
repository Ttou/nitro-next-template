import { Module } from '@nestjs/common'
import { NoticeStreamModule } from './notice-stream.module'
import { SystemNoticeController } from './notice.controller'
import { SystemNoticeService } from './notice.service'

@Module({
  imports: [NoticeStreamModule],
  controllers: [SystemNoticeController],
  providers: [SystemNoticeService],
})
export class SystemNoticeModule {}
