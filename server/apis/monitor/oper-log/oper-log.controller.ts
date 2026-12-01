/**
 * 操作日志接口：分页查询、查看详情、批量删除、清空与导出 Excel。
 */
import type { FindMonitorOperLogDetailReqDto, FindMonitorOperLogPageReqDto, RemoveReqDto } from '~shared/dtos'
import { Body, Controller, Delete, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { ExcelService } from '~nestjs-modules/excel'
import { OperLog } from '~server/interceptors'
import { findMonitorOperLogDetailReqSchema, findMonitorOperLogDetailResSchema, findMonitorOperLogPageReqSchema, findMonitorOperLogPageResSchema, removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { exportMonitorOperLogExcel } from './oper-log.excel'
import { MonitorOperLogService } from './oper-log.service'

@ApiTags('操作日志接口')
@ApiBearerAuth()
@Controller()
/** 操作日志查询与导出接口 */
export class MonitorOperLogController {
  constructor(
    private monitorOperLogService: MonitorOperLogService,
    private excelService: ExcelService,
  ) {}

  @ApiOperation({ summary: '分页查询操作日志' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: findMonitorOperLogPageResSchema(),
  })
  @XltCheckPermission(PermissionEnum.MONITOR_OPER_LOG_FIND_PAGE)
  @Post('findPage')
  async findPage(@Body({
    schema: findMonitorOperLogPageReqSchema(),
  }) dto: FindMonitorOperLogPageReqDto,
  ) {
    return this.monitorOperLogService.findPage(dto)
  }

  @ApiOperation({ summary: '查询操作日志详情' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: findMonitorOperLogDetailResSchema(),
  })
  @XltCheckPermission(PermissionEnum.MONITOR_OPER_LOG_FIND_PAGE)
  @Post('findOne')
  async findOne(@Body({
    schema: findMonitorOperLogDetailReqSchema(),
  }) dto: FindMonitorOperLogDetailReqDto,
  ) {
    return this.monitorOperLogService.findOne(dto)
  }

  @ApiOperation({ summary: '删除操作日志' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '操作日志', businessType: OperLogBusinessTypeEnum.DELETE })
  @XltCheckPermission(PermissionEnum.MONITOR_OPER_LOG_REMOVE)
  @Delete('remove')
  async remove(@Body({
    schema: removeReqSchema(),
  }) dto: RemoveReqDto,
  ) {
    return await this.monitorOperLogService.remove(dto)
  }

  @ApiOperation({ summary: '清空操作日志' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '操作日志', businessType: OperLogBusinessTypeEnum.CLEAN })
  @XltCheckPermission(PermissionEnum.MONITOR_OPER_LOG_CLEAR)
  @Delete('clear')
  async clear() {
    return await this.monitorOperLogService.clear()
  }

  @ApiOperation({ summary: '导出操作日志' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @OperLog({ title: '操作日志', businessType: OperLogBusinessTypeEnum.EXPORT })
  @XltCheckPermission(PermissionEnum.MONITOR_OPER_LOG_EXPORT)
  @Post('export')
  async export(@Body({
    schema: findMonitorOperLogPageReqSchema(),
  }) dto: FindMonitorOperLogPageReqDto,
  ) {
    const data = await this.monitorOperLogService.findList(dto)
    return this.excelService.exportFile(exportMonitorOperLogExcel(), data)
  }
}
