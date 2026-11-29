import { Module } from '@nestjs/common'
import { SystemNoticeController } from './notice.controller'
import { SystemNoticeService } from './notice.service'

@Module({
  controllers: [SystemNoticeController],
  providers: [SystemNoticeService],
})
export class SystemNoticeModule {}
