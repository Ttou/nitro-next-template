import type { Opt } from '@mikro-orm/core'
import type { IYesOrNoEnum } from '../../shared/enums/index.ts'
import type { IApprovalFormRule } from '../../shared/types/index.ts'
import { Entity, Enum, Property } from '@mikro-orm/decorators/legacy'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 审批模板表 sys_approval_template：templateKey 全局唯一，表单与节点定义挂在模板下。
 *
 * 修改表单或节点时 version +1；在途实例保存提交时的快照，不受后续修改影响。
 */
@Entity({ tableName: 'sys_approval_template' })
export class SysApprovalTemplateEntity extends BaseEntity {
  /** 模板标识，全局唯一，供代码内发起时引用 */
  @Property({ type: 'string', length: 64, unique: true })
  templateKey!: string

  @Property({ type: 'string', length: 64 })
  templateName!: string

  /** 分类，取值走字典 approval_category */
  @Property({ type: 'string', length: 32 })
  category!: string

  /** 发起页图标（Iconify 名） */
  @Property({ type: 'string', length: 64, nullable: true })
  icon?: string | null

  /** 表单规则（form-create 设计器产出）：前端据此渲染，服务端据此二次校验 */
  @Property({ type: 'json' })
  formSchema!: IApprovalFormRule[]

  /** 抄送人用户 ID，发起时展开写入 sys_approval_cc，只知会不参与审批 */
  @Property({ type: 'json', nullable: true })
  ccUserIds?: string[] | null

  /** 每次修改表单或节点 +1，实例快照记录该值 */
  @Property({ type: 'integer', default: 1 })
  version!: Opt<number>

  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.YES,
  })
  isAvailable!: Opt<IYesOrNoEnum>

  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.NO,
  })
  isDelete!: Opt<IYesOrNoEnum>

  @Property({ type: 'string', nullable: true })
  remark?: string | null
}
