/**
 * 当前用户模块：依赖通知流模块以提供 SSE 推送。
 */
import { Module } from '@nestjs/common'
import { NoticeStreamModule } from '../system/notice/notice-stream.module'
import { CurrentUserController } from './current-user.controller'

@Module({
  imports: [NoticeStreamModule],
  controllers: [CurrentUserController],
})
/** 提供当前用户个人中心相关能力 */
export class CurrentUserModule {}
