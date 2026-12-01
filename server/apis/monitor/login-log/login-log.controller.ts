/**
 * 登录日志接口：分页查询、批量删除、清空与导出 Excel。
 */
import type { FindMonitorLoginLogPageReqDto, RemoveReqDto } from '~shared/dtos'
import { Body, Controller, Delete, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { ExcelService } from '~nestjs-modules/excel'
import { OperLog } from '~server/interceptors'
import { findMonitorLoginLogPageReqSchema, findMonitorLoginLogPageResSchema, removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { exportMonitorLoginLogExcel } from './login-log.excel'
import { MonitorLoginLogService } from './login-log.service'

@ApiTags('登录日志接口')
@ApiBearerAuth()
@Controller()
/** 登录日志查询与导出接口 */
export class MonitorLoginLogController {
  constructor(
    private monitorLoginLogService: MonitorLoginLogService,
    private excelService: ExcelService,
  ) {}

  @ApiOperation({ summary: '分页查询登录日志' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: findMonitorLoginLogPageResSchema(),
  })
  @XltCheckPermission(PermissionEnum.MONITOR_LOGIN_LOG_FIND_PAGE)
  @Post('findPage')
  async findPage(@Body({
    schema: findMonitorLoginLogPageReqSchema(),
  }) dto: FindMonitorLoginLogPageReqDto,
  ) {
    return this.monitorLoginLogService.findPage(dto)
  }

  @ApiOperation({ summary: '删除登录日志' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '登录日志', businessType: OperLogBusinessTypeEnum.DELETE })
  @XltCheckPermission(PermissionEnum.MONITOR_LOGIN_LOG_REMOVE)
  @Delete('remove')
  async remove(@Body({
    schema: removeReqSchema(),
  }) dto: RemoveReqDto,
  ) {
    return await this.monitorLoginLogService.remove(dto)
  }

  @ApiOperation({ summary: '清空登录日志' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '登录日志', businessType: OperLogBusinessTypeEnum.CLEAN })
  @XltCheckPermission(PermissionEnum.MONITOR_LOGIN_LOG_CLEAR)
  @Delete('clear')
  async clear() {
    return await this.monitorLoginLogService.clear()
  }

  @ApiOperation({ summary: '导出登录日志' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @OperLog({ title: '登录日志', businessType: OperLogBusinessTypeEnum.EXPORT })
  @XltCheckPermission(PermissionEnum.MONITOR_LOGIN_LOG_EXPORT)
  @Post('export')
  async export(@Body({
    schema: findMonitorLoginLogPageReqSchema(),
  }) dto: FindMonitorLoginLogPageReqDto,
  ) {
    const data = await this.monitorLoginLogService.findList(dto)
    return this.excelService.exportFile(exportMonitorLoginLogExcel(), data)
  }
}
