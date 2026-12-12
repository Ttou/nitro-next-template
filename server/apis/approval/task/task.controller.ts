import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { OperLog } from '~server/interceptors'
import { AddApprovalTaskSignerReqDto, ApprovalCandidateQueryReqDto, ApprovalIdParamDto, ApprovalTransferCandidateDto, ApproveApprovalTaskReqDto, BatchApproveApprovalTaskReqDto, BatchApproveApprovalTaskResDto, FindApprovalPendingPageReqDto, FindApprovalPendingPageResDto, RejectApprovalTaskReqDto, TransferApprovalTaskReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { ApprovalTaskService } from './task.service'

/**
 * 审批任务接口：同意 / 驳回，写入任务后发信号给工作流推进
 */
@ApiTags('审批任务接口')
@ApiBearerAuth()
@Controller('task')
export class ApprovalTaskController {
  constructor(
    private readonly taskService: ApprovalTaskService,
  ) {}

  @ApiOperation({ summary: '同意审批' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批任务', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.APPROVAL_TASK_APPROVE)
  @Post(':id/approve')
  async approve(@Param() param: ApprovalIdParamDto, @Body() dto: ApproveApprovalTaskReqDto) {
    return await this.taskService.approve(param.id, dto)
  }

  @ApiOperation({ summary: '批量同意审批' })
  @ApiOkResponse({ description: '请求成功', type: BatchApproveApprovalTaskResDto })
  @OperLog({ title: '审批任务', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.APPROVAL_TASK_APPROVE)
  @Post('batchApprove')
  async batchApprove(@Body() dto: BatchApproveApprovalTaskReqDto) {
    return await this.taskService.batchApprove(dto)
  }

  @ApiOperation({ summary: '驳回审批' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批任务', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.APPROVAL_TASK_REJECT)
  @Post(':id/reject')
  async reject(@Param() param: ApprovalIdParamDto, @Body() dto: RejectApprovalTaskReqDto) {
    return await this.taskService.reject(param.id, dto.comment)
  }

  @ApiOperation({ summary: '转交审批' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批任务', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.APPROVAL_TASK_TRANSFER)
  @Post(':id/transfer')
  async transfer(@Param() param: ApprovalIdParamDto, @Body() dto: TransferApprovalTaskReqDto) {
    return await this.taskService.transfer(param.id, dto)
  }

  @ApiOperation({ summary: '转交候选人' })
  @ApiOkResponse({
    description: '请求成功',
    type: [ApprovalTransferCandidateDto],
  })
  @XltCheckPermission(PermissionEnum.APPROVAL_TASK_TRANSFER)
  @Get('transferCandidates')
  async transferCandidates(@Query() query: ApprovalCandidateQueryReqDto) {
    return await this.taskService.findTransferCandidates(query)
  }

  @ApiOperation({ summary: '管理员待办分页' })
  @ApiOkResponse({ description: '请求成功', type: FindApprovalPendingPageResDto })
  @XltCheckPermission(PermissionEnum.APPROVAL_TASK_REASSIGN)
  @Post('pending/findPage')
  async findPendingPage(@Body() dto: FindApprovalPendingPageReqDto) {
    return await this.taskService.findPendingPage(dto)
  }

  @ApiOperation({ summary: '改派候选人' })
  @ApiOkResponse({
    description: '请求成功',
    type: [ApprovalTransferCandidateDto],
  })
  @XltCheckPermission(PermissionEnum.APPROVAL_TASK_REASSIGN)
  @Get('reassignCandidates')
  async reassignCandidates(@Query() query: ApprovalCandidateQueryReqDto) {
    return await this.taskService.findReassignCandidates(query)
  }

  @ApiOperation({ summary: '管理员改派审批' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批任务', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.APPROVAL_TASK_REASSIGN)
  @Post(':id/reassign')
  async reassign(@Param() param: ApprovalIdParamDto, @Body() dto: TransferApprovalTaskReqDto) {
    return await this.taskService.reassign(param.id, dto)
  }

  @ApiOperation({ summary: '加签' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批任务', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.APPROVAL_TASK_ADD_SIGNER)
  @Post(':id/addSigner')
  async addSigner(@Param() param: ApprovalIdParamDto, @Body() dto: AddApprovalTaskSignerReqDto) {
    return await this.taskService.addSigner(param.id, dto)
  }

  @ApiOperation({ summary: '加签候选人' })
  @ApiOkResponse({
    description: '请求成功',
    type: [ApprovalTransferCandidateDto],
  })
  @XltCheckPermission(PermissionEnum.APPROVAL_TASK_ADD_SIGNER)
  @Get('signerCandidates')
  async signerCandidates(@Query() query: ApprovalCandidateQueryReqDto) {
    return await this.taskService.findSignerCandidates(query)
  }
}
