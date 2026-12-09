/**
 * 调度日志接口：分页查询、批量删除与清空。
 */
import { Body, Controller, Delete, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { OperLog } from '~server/interceptors'
import { FindMonitorJobLogPageReqDto, FindMonitorJobLogPageResDto, RemoveReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { MonitorJobLogService } from './job-log.service'

@ApiTags('调度日志接口')
@ApiBearerAuth()
@Controller()
/** 调度日志查询与清理接口 */
export class MonitorJobLogController {
  constructor(
    private monitorJobLogService: MonitorJobLogService,
  ) {}

  @ApiOperation({ summary: '分页查询调度日志' })
  @ApiOkResponse({
    description: '请求成功',
    type: FindMonitorJobLogPageResDto,
  })
  @XltCheckPermission(PermissionEnum.MONITOR_JOB_LOG_FIND_PAGE)
  @Post('findPage')
  async findPage(@Body() dto: FindMonitorJobLogPageReqDto,
  ) {
    return await this.monitorJobLogService.findPage(dto)
  }

  @ApiOperation({ summary: '删除调度日志' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '调度日志', businessType: OperLogBusinessTypeEnum.DELETE })
  @XltCheckPermission(PermissionEnum.MONITOR_JOB_LOG_REMOVE)
  @Delete('remove')
  async remove(@Body() dto: RemoveReqDto,
  ) {
    return await this.monitorJobLogService.remove(dto)
  }

  @ApiOperation({ summary: '清空调度日志' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '调度日志', businessType: OperLogBusinessTypeEnum.CLEAN })
  @XltCheckPermission(PermissionEnum.MONITOR_JOB_LOG_CLEAR)
  @Delete('clear')
  async clear() {
    return await this.monitorJobLogService.clear()
  }
}
