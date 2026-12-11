import { Body, Controller, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { FindApprovalStatisticsReqDto, FindApprovalStatisticsResDto } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'
import { ApprovalStatisticsService } from './statistics.service'

/**
 * 审批效率统计接口：按提交时间范围汇总处理量、通过率与平均耗时
 */
@ApiTags('审批统计接口')
@ApiBearerAuth()
@Controller('statistics')
export class ApprovalStatisticsController {
  constructor(
    private readonly statisticsService: ApprovalStatisticsService,
  ) {}

  @ApiOperation({ summary: '查询审批效率统计' })
  @ApiOkResponse({
    description: '请求成功',
    type: FindApprovalStatisticsResDto,
  })
  @XltCheckPermission(PermissionEnum.APPROVAL_STATISTICS)
  @Post('summary')
  async summary(@Body() dto: FindApprovalStatisticsReqDto) {
    return await this.statisticsService.summary(dto)
  }
}
