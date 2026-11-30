import { Module } from '@nestjs/common'
import { NoticeStreamModule } from '../system/notice/notice-stream.module'
import { CurrentUserController } from './current-user.controller'
import { CurrentUserService } from './current-user.service'

@Module({
  imports: [NoticeStreamModule],
  controllers: [CurrentUserController],
  providers: [CurrentUserService],
})
export class CurrentUserModule {}
