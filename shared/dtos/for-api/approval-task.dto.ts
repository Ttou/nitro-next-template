import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator'

/**
 * 同意审批请求
 */
export class ApproveApprovalTaskReqDto {
  @ApiPropertyOptional({ description: '审批意见' })
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: '审批意见不能超过 500 字' })
  comment?: string
}

/**
 * 驳回审批请求：意见必填
 */
export class RejectApprovalTaskReqDto {
  @ApiProperty({ description: '驳回意见' })
  @IsString()
  @IsNotEmpty({ message: '驳回意见不能为空' })
  @MaxLength(500, { message: '驳回意见不能超过 500 字' })
  comment!: string
}

/**
 * 转交候选人：审批人无法访问用户管理接口，这里只暴露昵称与 ID
 */
export class ApprovalTransferCandidateDto {
  @ApiProperty({ description: '用户 ID' })
  id!: string

  @ApiProperty({ description: '昵称' })
  nickName!: string
}

/**
 * 转交审批请求：把当前待办改派给其他审批人，节点与实例状态不变
 */
export class TransferApprovalTaskReqDto {
  @ApiProperty({ description: '转交对象用户 ID' })
  @IsUUID('7', { message: '转交对象 ID 格式不正确' })
  targetUserId!: string

  @ApiPropertyOptional({ description: '转交说明' })
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: '转交说明不能超过 500 字' })
  comment?: string
}
