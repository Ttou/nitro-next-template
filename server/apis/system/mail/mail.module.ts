import { Module } from '@nestjs/common'
import { SystemMailController } from './mail.controller'

/**
 * 邮件服务模块：仅注册邮件管理接口，邮件的实际发送能力由全局 MailModule 提供
 */
@Module({
  controllers: [SystemMailController],
})
export class SystemMailModule {}
