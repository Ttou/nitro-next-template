import { Global, Module } from '@nestjs/common'
import { MailModule as NestMailModule } from '@nestjs/mail'
import { ConfigService } from '~server/config'
import { MailOptions } from '~server/config/options/mail.option'
import { MailLogService } from './mail-log.service'
import { MailService } from './mail.service'
import { ApprovalReminderMail, ApprovalResultMail, ApprovalTodoMail, ResetPasswordMail, TestMail, UserCreatedMail, VerifyEmailMail } from './mails'

/**
 * 全局邮件模块：装配底层 Mailer、日志服务与各类业务邮件模板
 */
@Global()
@Module({
  imports: [
    NestMailModule.forRootAsync({
      useClass: MailOptions,
      inject: [ConfigService],
    }),
  ],
  providers: [
    MailLogService,
    MailService,
    ResetPasswordMail,
    TestMail,
    UserCreatedMail,
    VerifyEmailMail,
    ApprovalTodoMail,
    ApprovalResultMail,
    ApprovalReminderMail,
  ],
  exports: [
    MailLogService,
    MailService,
  ],
})
export class AppMailModule {}
