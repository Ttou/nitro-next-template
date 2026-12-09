import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy'
import { generateId } from '../../shared/utils/index.ts'

/**
 * 登录日志表 sys_login_log：记录每次登录的账号、来源与结果。
 *
 * 只追加不改写，不继承 BaseEntity，因此没有创建 / 更新人字段。
 */
@Entity({ tableName: 'sys_login_log' })
export class SysLoginLogEntity {
  @PrimaryKey({
    type: 'string',
    length: 36,
    onCreate: () => generateId(),
  })
  id!: string

  @Property({ type: 'string' })
  ip!: string

  @Property({ type: 'string' })
  location!: string

  @Property({ type: 'string' })
  userName!: string

  /** 原始 User-Agent 字符串，解析后的结构化结果由 DTO 生成 */
  @Property({ type: 'text' })
  userAgent!: string

  @Property({ type: 'string', nullable: true })
  token?: string | null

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
