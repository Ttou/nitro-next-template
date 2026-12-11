import { Body, Controller, Get, Param, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { OperLog } from '~server/interceptors'
import { AddApprovalTaskSignerReqDto, ApprovalIdParamDto, ApprovalTransferCandidateDto, ApproveApprovalTaskReqDto, RejectApprovalTaskReqDto, TransferApprovalTaskReqDto } from '~shared/dtos'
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
  async transferCandidates() {
    return await this.taskService.findTransferCandidates()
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
  async signerCandidates() {
    return await this.taskService.findSignerCandidates()
  }
}
