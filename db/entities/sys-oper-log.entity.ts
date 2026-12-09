import type { IOperLogBusinessTypeEnum } from '../../shared/enums/index.ts'
import { Entity, Enum, PrimaryKey, Property } from '@mikro-orm/decorators/legacy'
import { OperLogBusinessTypeEnumValues } from '../../shared/enums/index.ts'
import { generateId } from '../../shared/utils/index.ts'

/**
 * 操作日志表 sys_oper_log：记录后台写操作的请求信息与执行结果。
 *
 * 只追加不改写，不继承 BaseEntity，因此没有创建 / 更新人字段。
 */
@Entity({ tableName: 'sys_oper_log' })
export class SysOperLogEntity {
  @PrimaryKey({
    type: 'string',
    length: 36,
    onCreate: () => generateId(),
  })
  id!: string

  @Property({ type: 'string' })
  title!: string

  /** 业务类型：新增 / 修改 / 删除 / 授权 / 导入导出等 */
  @Enum({
    items: () => OperLogBusinessTypeEnumValues,
  })
  businessType!: IOperLogBusinessTypeEnum

  @Property({ type: 'string' })
  method!: string

  @Property({ type: 'string' })
  requestMethod!: string

  @Property({ type: 'string' })
  operName!: string

  @Property({ type: 'string' })
  operUrl!: string

  @Property({ type: 'string' })
  operIp!: string

  @Property({ type: 'string' })
  location!: string

  @Property({ type: 'text', nullable: true })
  operParam?: string | null

  @Property({ type: 'integer' })
  status!: number

  @Property({ type: 'text', nullable: true })
  errorMsg?: string | null

  @Property({ type: 'datetime' })
  operateTime!: Date

  /** 请求耗时，单位毫秒 */
  @Property({ type: 'integer' })
  costTime!: number
}
