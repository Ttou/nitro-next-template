import { Global, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { MailModule as NestMailModule } from '@nestjs/mail'
import { MailOptions } from '~server/configs/options/mail.option'
import { MailLogService } from './mail-log.service'
import { MailService } from './mail.service'
import { ResetPasswordMail, TestMail, UserCreatedMail } from './mails'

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
  ],
  exports: [
    MailLogService,
    MailService,
  ],
})
export class AppMailModule {}
