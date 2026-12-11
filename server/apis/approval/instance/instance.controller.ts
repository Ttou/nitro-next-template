import { Body, Controller, Get, Param, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { OperLog } from '~server/interceptors'
import { ApprovalApproverCandidateDto, ApprovalAvailableTemplateDto, ApprovalIdParamDto, ApprovalInstanceDetailResDto, ApprovalTodoCountResDto, CancelApprovalInstanceReqDto, FindApprovalTaskPageReqDto, FindApprovalTaskPageResDto, FindMyApprovalCcPageReqDto, FindMyApprovalCcPageResDto, FindMyApprovalInstancePageReqDto, FindMyApprovalInstancePageResDto, SubmitApprovalInstanceReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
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
  ) {}

  @ApiOperation({ summary: '发起页可选模板' })
  @ApiOkResponse({
    description: '请求成功',
    type: [ApprovalAvailableTemplateDto],
  })
  @XltCheckPermission(PermissionEnum.APPROVAL_INSTANCE_SUBMIT)
  @Get('availableTemplate')
  async availableTemplate() {
    return await this.instanceService.findAvailableTemplateList()
  }

  @ApiOperation({ summary: '自选审批人候选人' })
  @ApiOkResponse({
    description: '请求成功',
    type: [ApprovalApproverCandidateDto],
  })
  @XltCheckPermission(PermissionEnum.APPROVAL_INSTANCE_SUBMIT)
  @Get('approverCandidates')
  async approverCandidates() {
    return await this.instanceService.findApproverCandidates()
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
    return await this.instanceService.findMinePage(dto)
  }

  @ApiOperation({ summary: '待我审批分页列表' })
  @ApiOkResponse({ description: '请求成功', type: FindApprovalTaskPageResDto })
  @XltCheckPermission(PermissionEnum.APPROVAL_TODO_FIND_PAGE)
  @Post('todo/findPage')
  async findTodoPage(@Body() dto: FindApprovalTaskPageReqDto) {
    return await this.instanceService.findTodoPage(dto)
  }

  @ApiOperation({ summary: '待办数量' })
  @ApiOkResponse({ description: '请求成功', type: ApprovalTodoCountResDto })
  @XltCheckPermission(PermissionEnum.APPROVAL_TODO_FIND_PAGE)
  @Get('todo/count')
  async todoCount() {
    return await this.instanceService.todoCount()
  }

  @ApiOperation({ summary: '我审批的分页列表' })
  @ApiOkResponse({ description: '请求成功', type: FindApprovalTaskPageResDto })
  @XltCheckPermission(PermissionEnum.APPROVAL_DONE_FIND_PAGE)
  @Post('done/findPage')
  async findDonePage(@Body() dto: FindApprovalTaskPageReqDto) {
    return await this.instanceService.findDonePage(dto)
  }

  @ApiOperation({ summary: '抄送我的分页列表' })
  @ApiOkResponse({ description: '请求成功', type: FindMyApprovalCcPageResDto })
  @XltCheckPermission(PermissionEnum.APPROVAL_CC_FIND_PAGE)
  @Post('cc/findPage')
  async findCcPage(@Body() dto: FindMyApprovalCcPageReqDto) {
    return await this.instanceService.findCcPage(dto)
  }

  @ApiOperation({ summary: '审批详情' })
  @ApiOkResponse({ description: '请求成功', type: ApprovalInstanceDetailResDto })
  @XltCheckPermission(PermissionEnum.APPROVAL_INSTANCE_DETAIL)
  @Get(':id')
  async findDetail(@Param() param: ApprovalIdParamDto) {
    return await this.instanceService.findDetail(param.id)
  }

  @ApiOperation({ summary: '撤回审批' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批实例', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.APPROVAL_INSTANCE_CANCEL)
  @Post(':id/cancel')
  async cancel(@Param() param: ApprovalIdParamDto, @Body() dto: CancelApprovalInstanceReqDto) {
    return await this.instanceService.cancel(param.id, dto.reason)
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
