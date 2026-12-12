/**
 * 审批表单规则、节点快照与表单值的类型，前后端共用。
 *
 * 表单由 `@form-create/designer` 设计，存储的是 form-create 规则数组；
 * 服务端只依赖规则里的 `field` / `title` / `type` / `validate` / `props` / `options`，
 * 其余字段（样式、事件、扩展属性）原样保存与透传。
 */
import type { IApprovalApproverTypeEnum, IApprovalConditionOperatorEnum, IApprovalMultiModeEnum } from '../enums/approval.ts'
import type { IApprovalFlowGraph } from './approval-flow.ts'

/** form-create 规则中的校验项 */
export interface IApprovalFormRuleValidate {
  required?: boolean
  message?: string
  [key: string]: unknown
}

/** form-create 规则（设计器产出，字段结构见 form-create 文档） */
export interface IApprovalFormRule {
  /** 控件类型，如 input / inputNumber / select / datePicker / upload */
  type?: string
  /** 提交数据的键，未设置 field 的规则不参与提交与校验 */
  field?: string
  /** 控件标题 */
  title?: string
  name?: string
  props?: Record<string, any>
  validate?: IApprovalFormRuleValidate[]
  options?: Array<{
    label: string
    value: string | number | boolean
    [key: string]: unknown
  }>
  /** 子规则（如分组、栅格布局） */
  children?: IApprovalFormRule[]
  [key: string]: unknown
}

/** 附件控件的取值：只留文件记录 id 与展示名，附件统一存为私有文件 */
export interface IApprovalFormFile {
  /** `sys_storage_file.id` */
  id: string
  /** 文件在存储中的路径 */
  key?: string
  /** 原始文件名，详情页展示用 */
  name?: string
  /** el-upload 列表项的 uid，编辑态回显与删除用 */
  uid?: number
}

/** 表单值：键为规则的 field；附件为文件记录数组（`limit` 为 1 时可能是单个记录） */
export type IApprovalFormValue = Record<string, string | number | boolean | string[] | IApprovalFormFile | IApprovalFormFile[] | null>

/** 节点条件：按表单值决定该节点是否参与审批，条件不满足的节点在提交时被剔除 */
export interface IApprovalNodeCondition {
  /** 表单字段（规则的 field） */
  field: string
  operator: IApprovalConditionOperatorEnum
  /** 单值比较存字符串；in / notIn 存多值；empty / notEmpty 不需要值 */
  value?: string | string[]
}

/** 提交时冻结的节点快照，存于 `sys_approval_instance.template_snapshot` */
export interface IApprovalNodeSnapshot {
  /** 流程图节点 ID，运行态按它推进 */
  nodeId: string
  /** 展示与任务排序用的节点序号，同一实例内唯一 */
  nodeOrder: number
  nodeName: string
  approverType: IApprovalApproverTypeEnum
  /** USER 存用户 ID，ROLE 存角色 ID；DEPT_LEADER / SELF_SELECT 为空 */
  approverValues: string[]
  multiMode: IApprovalMultiModeEnum
  /** 是否允许转交；旧快照没有该字段时按允许处理 */
  allowTransfer?: boolean
  /** 提交时解析出的审批人，ROLE 节点冻结成员，避免角色变更影响在途单据 */
  resolvedApproverValues?: string[]
}

/** 提交时冻结的模板快照 */
export interface IApprovalTemplateSnapshot {
  templateId: string
  templateKey: string
  templateName: string
  version: number
  formSchema: IApprovalFormRule[]
  /** 抄送人用户 ID，只知会不参与审批；早期快照可能没有该字段 */
  ccUserIds?: string[]
  nodes: IApprovalNodeSnapshot[]
  /** 提交时冻结的流程图，运行态推进的唯一依据；旧实例为空时需先跑数据迁移 */
  flowGraph?: IApprovalFlowGraph | null
}
