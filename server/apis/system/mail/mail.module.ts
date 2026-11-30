import { Module } from '@nestjs/common'
import { SystemMailController } from './mail.controller'

@Module({
  controllers: [SystemMailController],
})
export class SystemMailModule {}
