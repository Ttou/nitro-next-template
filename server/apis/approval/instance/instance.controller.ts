import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { OperLog } from '~server/interceptors'
import { ApprovalApproverCandidateDto, ApprovalAvailableTemplateDto, ApprovalCandidateQueryReqDto, ApprovalIdParamDto, ApprovalInstanceDetailResDto, ApprovalTodoCountResDto, CancelApprovalInstanceReqDto, FindAllApprovalInstancePageReqDto, FindAllApprovalInstancePageResDto, FindApprovalTaskPageReqDto, FindApprovalTaskPageResDto, FindMyApprovalCcPageReqDto, FindMyApprovalCcPageResDto, FindMyApprovalInstancePageReqDto, FindMyApprovalInstancePageResDto, SubmitApprovalInstanceReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { ApprovalInstanceQueryService } from './instance-query.service'
import { ApprovalInstanceService } from './instance.service'

/**
 * 审批实例接口：发起、我的申请、待我审批、我审批的、详情与撤回
 */
@ApiTags('审批实例接口')
@ApiBearerAuth()
@Controller('instance')
export class ApprovalInstanceController {
  constructor(
    private readonly instanceService: ApprovalInstanceService,
    private readonly queryService: ApprovalInstanceQueryService,
  ) {}

  @ApiOperation({ summary: '发起页可选模板' })
  @ApiOkResponse({
    description: '请求成功',
    type: [ApprovalAvailableTemplateDto],
  })
  @XltCheckPermission(PermissionEnum.APPROVAL_INSTANCE_SUBMIT)
  @Get('availableTemplate')
  async availableTemplate() {
    return await this.queryService.findAvailableTemplateList()
  }

  @ApiOperation({ summary: '自选审批人候选人' })
  @ApiOkResponse({
    description: '请求成功',
    type: [ApprovalApproverCandidateDto],
  })
  @XltCheckPermission(PermissionEnum.APPROVAL_INSTANCE_SUBMIT)
  @Get('approverCandidates')
  async approverCandidates(@Query() query: ApprovalCandidateQueryReqDto) {
    return await this.queryService.findApproverCandidates(query)
  }

  @ApiOperation({ summary: '发起审批' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批实例', businessType: OperLogBusinessTypeEnum.INSERT })
  @XltCheckPermission(PermissionEnum.APPROVAL_INSTANCE_SUBMIT)
  @Post('submit')
  async submit(@Body() dto: SubmitApprovalInstanceReqDto) {
    return await this.instanceService.submit(dto)
  }

  @ApiOperation({ summary: '我的申请分页列表' })
  @ApiOkResponse({ description: '请求成功', type: FindMyApprovalInstancePageResDto })
  @XltCheckPermission(PermissionEnum.APPROVAL_INSTANCE_FIND_PAGE)
  @Post('mine/findPage')
  async findMinePage(@Body() dto: FindMyApprovalInstancePageReqDto) {
    return await this.queryService.findMinePage(dto)
  }

  @ApiOperation({ summary: '待我审批分页列表' })
  @ApiOkResponse({ description: '请求成功', type: FindApprovalTaskPageResDto })
  @XltCheckPermission(PermissionEnum.APPROVAL_TODO_FIND_PAGE)
  @Post('todo/findPage')
  async findTodoPage(@Body() dto: FindApprovalTaskPageReqDto) {
    return await this.queryService.findTodoPage(dto)
  }

  @ApiOperation({ summary: '待办数量' })
  @ApiOkResponse({ description: '请求成功', type: ApprovalTodoCountResDto })
  @XltCheckPermission(PermissionEnum.APPROVAL_TODO_FIND_PAGE)
  @Get('todo/count')
  async todoCount() {
    return await this.queryService.todoCount()
  }

  @ApiOperation({ summary: '我审批的分页列表' })
  @ApiOkResponse({ description: '请求成功', type: FindApprovalTaskPageResDto })
  @XltCheckPermission(PermissionEnum.APPROVAL_DONE_FIND_PAGE)
  @Post('done/findPage')
  async findDonePage(@Body() dto: FindApprovalTaskPageReqDto) {
    return await this.queryService.findDonePage(dto)
  }

  @ApiOperation({ summary: '抄送我的分页列表' })
  @ApiOkResponse({ description: '请求成功', type: FindMyApprovalCcPageResDto })
  @XltCheckPermission(PermissionEnum.APPROVAL_CC_FIND_PAGE)
  @Post('cc/findPage')
  async findCcPage(@Body() dto: FindMyApprovalCcPageReqDto) {
    return await this.queryService.findCcPage(dto)
  }

  @ApiOperation({ summary: '管理员全部审批分页列表' })
  @ApiOkResponse({ description: '请求成功', type: FindAllApprovalInstancePageResDto })
  @XltCheckPermission(PermissionEnum.APPROVAL_INSTANCE_FIND_ALL)
  @Post('all/findPage')
  async findAllPage(@Body() dto: FindAllApprovalInstancePageReqDto) {
    return await this.queryService.findAllPage(dto)
  }

  @ApiOperation({ summary: '审批详情' })
  @ApiOkResponse({ description: '请求成功', type: ApprovalInstanceDetailResDto })
  @Get(':id')
  async findDetail(@Param() param: ApprovalIdParamDto) {
    return await this.queryService.findDetail(param.id)
  }

  @ApiOperation({ summary: '撤回审批' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批实例', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.APPROVAL_INSTANCE_CANCEL)
  @Post(':id/cancel')
  async cancel(@Param() param: ApprovalIdParamDto, @Body() dto: CancelApprovalInstanceReqDto) {
    return await this.instanceService.cancel(param.id, dto.reason)
  }

  @ApiOperation({ summary: '手动催办当前审批节点' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批实例', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.APPROVAL_INSTANCE_REMIND)
  @Post(':id/remind')
  async remind(@Param() param: ApprovalIdParamDto) {
    return await this.instanceService.remind(param.id)
  }

  @ApiOperation({ summary: '重试失败的工作流实例' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批实例', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.APPROVAL_INSTANCE_RETRY)
  @Post(':id/retry')
  async retryWorkflow(@Param() param: ApprovalIdParamDto) {
    return await this.instanceService.retryWorkflow(param.id)
  }
}
