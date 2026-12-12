import type { CreateApprovalTemplateReqDto } from '~shared/dtos'
import type { IApprovalFlowGraph } from '~shared/types'
import { BadRequestException } from '@nestjs/common'
import { flattenApprovalRules, getLinearApprovalNodes, validateApprovalFlowGraph } from '~shared/utils'

type ApprovalNodeInput = NonNullable<CreateApprovalTemplateReqDto['nodes']>[number]

/**
 * 校验收到的流程图并转换成现有节点表结构。
 *
 * 阶段 A 的运行时仍只认 `sys_approval_template_node`，因此流程图必须能归一化成
 * 「开始 → 审批节点链 → 结束」；结构问题在这里一次性拦掉，后续复用 `prepareNodes`
 * 校验审批人与节点条件。
 */
export function normalizeFlowGraphToNodeInputs(
  graph: IApprovalFlowGraph,
  formSchema: CreateApprovalTemplateReqDto['formSchema'],
): ApprovalNodeInput[] {
  const formFields = new Set(flattenApprovalRules(formSchema)
    .map(rule => rule.field)
    .filter((field): field is string => Boolean(field)))
  const error = validateApprovalFlowGraph(graph, { formFields })

  if (error) {
    throw new BadRequestException(error)
  }

  return getLinearApprovalNodes(graph).map((node, index) => ({
    nodeOrder: index + 1,
    nodeName: node.data.name.trim(),
    approverType: node.data.approverType!,
    approverValues: node.data.approverValues ?? [],
    multiMode: node.data.multiMode,
    allowTransfer: node.data.allowTransfer ?? true,
    condition: node.data.condition ?? undefined,
  }))
}
