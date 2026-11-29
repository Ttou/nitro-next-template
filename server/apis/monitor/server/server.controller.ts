import { Controller, Get } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { findMonitorServerInfoResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'
import { MonitorServerService } from './server.service'

@ApiTags('服务监控接口')
@ApiBearerAuth()
@Controller()
export class MonitorServerController {
  constructor(
    private monitorServerService: MonitorServerService,
  ) {}

  @ApiOperation({ summary: '查询服务器运行状态' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: findMonitorServerInfoResSchema(),
  })
  @XltCheckPermission(PermissionEnum.MONITOR_SERVER)
  @Get('info')
  async info() {
    return await this.monitorServerService.info()
  }
}
