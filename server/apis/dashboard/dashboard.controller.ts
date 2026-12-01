/**
 * 仪表盘概览接口，统计数据需具备仪表盘权限方可访问。
 */
import { Controller, Get } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { findDashboardSummaryResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'
import { DashboardService } from './dashboard.service'

@ApiTags('仪表盘接口')
@ApiBearerAuth()
@Controller()
/** 仪表盘统计接口 */
export class DashboardController {
  constructor(
    private dashboardService: DashboardService,
  ) {}

  @ApiOperation({ summary: '查询仪表盘统计概览' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: findDashboardSummaryResSchema(),
  })
  @XltCheckPermission(PermissionEnum.DASHBOARD)
  @Get('summary')
  async summary() {
    return await this.dashboardService.summary()
  }
}
