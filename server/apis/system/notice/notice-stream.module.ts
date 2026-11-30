import { Module } from '@nestjs/common'
import { NoticeStreamService } from './notice-stream.service'

@Module({
  providers: [NoticeStreamService],
  exports: [NoticeStreamService],
})
export class NoticeStreamModule {}
