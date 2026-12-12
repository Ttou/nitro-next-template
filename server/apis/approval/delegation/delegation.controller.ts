import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { OperLog } from '~server/interceptors'
import { ApprovalCandidateQueryReqDto, ApprovalDelegationCandidateDto, ApprovalIdParamDto, CreateApprovalDelegationReqDto, FindApprovalDelegationPageReqDto, FindApprovalDelegationPageResDto, RemoveReqDto, UpdateApprovalDelegationReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { ApprovalDelegationService } from './delegation.service'

/**
 * 审批委托接口：维护自己的委托规则，生效期内新产生的待办自动改派给代理人
 */
@ApiTags('审批委托接口')
@ApiBearerAuth()
@Controller('delegation')
export class ApprovalDelegationController {
  constructor(
    private readonly delegationService: ApprovalDelegationService,
  ) {}

  @ApiOperation({ summary: '新建审批委托' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批委托', businessType: OperLogBusinessTypeEnum.INSERT })
  @XltCheckPermission(PermissionEnum.APPROVAL_DELEGATION_CREATE)
  @Post('create')
  async create(@Body() dto: CreateApprovalDelegationReqDto) {
    return await this.delegationService.create(dto)
  }

  @ApiOperation({ summary: '查询我的委托分页列表' })
  @ApiOkResponse({ description: '请求成功', type: FindApprovalDelegationPageResDto })
  @XltCheckPermission(PermissionEnum.APPROVAL_DELEGATION_FIND_PAGE)
  @Post('findPage')
  async findPage(@Body() dto: FindApprovalDelegationPageReqDto) {
    return await this.delegationService.findPage(dto)
  }

  @ApiOperation({ summary: '更新审批委托' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批委托', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.APPROVAL_DELEGATION_UPDATE)
  @Post('update')
  async update(@Body() dto: UpdateApprovalDelegationReqDto) {
    return await this.delegationService.update(dto)
  }

  @ApiOperation({ summary: '删除审批委托' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批委托', businessType: OperLogBusinessTypeEnum.DELETE })
  @XltCheckPermission(PermissionEnum.APPROVAL_DELEGATION_REMOVE)
  @Delete('remove')
  async remove(@Body() dto: RemoveReqDto) {
    return await this.delegationService.remove(dto.ids)
  }

  @ApiOperation({ summary: '启用 / 停用审批委托' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批委托', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.APPROVAL_DELEGATION_UPDATE)
  @Patch(':id/toggleAvailable')
  async toggleAvailable(@Param() param: ApprovalIdParamDto) {
    return await this.delegationService.toggleAvailable(param.id)
  }

  @ApiOperation({ summary: '代理人候选人' })
  @ApiOkResponse({
    description: '请求成功',
    type: [ApprovalDelegationCandidateDto],
  })
  @XltCheckPermission(PermissionEnum.APPROVAL_DELEGATION_FIND_PAGE)
  @Get('candidates')
  async candidates(@Query() query: ApprovalCandidateQueryReqDto) {
    return await this.delegationService.findCandidates(query)
  }
}
