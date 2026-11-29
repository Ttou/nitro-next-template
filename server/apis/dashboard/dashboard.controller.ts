import { Controller, Get } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { findDashboardSummaryResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'
import { DashboardService } from './dashboard.service'

@ApiTags('仪表盘接口')
@ApiBearerAuth()
@Controller()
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
