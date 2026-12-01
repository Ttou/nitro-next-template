import type { FindSystemMailLogPageReqDto, RemoveReqDto, SendTestMailReqDto } from '~shared/dtos'
import { Body, Controller, Delete, Get, Header, NotFoundException, Param, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { APP_ENV, AppEnvEnum, ErrorEnum } from '~server/enums'
import { OperLog } from '~server/interceptors'
import { MailLogService, MailService } from '~server/modules/mail'
import { findSystemMailLogPageReqSchema, findSystemMailLogPageResSchema, removeReqSchema, sendTestMailReqSchema, sendTestMailResSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/**
 * 邮件服务接口：发送测试邮件、查询/删除邮件发送日志，
 * 以及开发环境下的模板预览
 */
@ApiTags('邮件服务接口')
@ApiBearerAuth()
@Controller()
export class SystemMailController {
  constructor(
    private mailService: MailService,
    private mailLogService: MailLogService,
  ) {}

  @ApiOperation({ summary: '发送测试邮件' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: sendTestMailResSchema(),
  })
  @OperLog({ title: '邮件服务', businessType: OperLogBusinessTypeEnum.OTHER })
  @XltCheckPermission(PermissionEnum.SYSTEM_MAIL_TEST)
  @Throttle({
    default: { limit: 5, ttl: 60_000 },
  })
  @Post('test')
  /** 限流为每分钟 5 次，避免被当作邮件轰炸入口 */
  async test(@Body({
    schema: sendTestMailReqSchema(),
  }) dto: SendTestMailReqDto,
  ) {
    return await this.mailService.sendTest(dto.to)
  }

  @ApiOperation({ summary: '分页查询邮件日志' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: findSystemMailLogPageResSchema(),
  })
  @XltCheckPermission(PermissionEnum.SYSTEM_MAIL_FIND_PAGE)
  @Post('log/findPage')
  async findPage(@Body({
    schema: findSystemMailLogPageReqSchema(),
  }) dto: FindSystemMailLogPageReqDto,
  ) {
    return await this.mailLogService.findPage(dto)
  }

  @ApiOperation({ summary: '删除邮件日志' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '邮件服务', businessType: OperLogBusinessTypeEnum.DELETE })
  @XltCheckPermission(PermissionEnum.SYSTEM_MAIL_REMOVE)
  @Delete('log/remove')
  async remove(@Body({
    schema: removeReqSchema(),
  }) dto: RemoveReqDto,
  ) {
    return await this.mailLogService.remove(dto)
  }

  @ApiOperation({ summary: '预览邮件模板（仅开发环境）' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'text/html': {
        schema: { type: 'string' },
      },
    },
  })
  @Header('content-type', 'text/html; charset=utf-8')
  @Get('preview/:template')
  /** 非开发环境一律按 404 处理，避免暴露模板内容 */
  async preview(@Param('template') template: string) {
    if (APP_ENV !== AppEnvEnum.DEV) {
      throw new NotFoundException(ErrorEnum.label(ErrorEnum.FORBIDDEN_ERROR))
    }

    return (await this.mailService.preview(template)).html
  }
}
