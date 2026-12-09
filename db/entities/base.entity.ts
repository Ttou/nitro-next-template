import { OptionalProps } from '@mikro-orm/core'
import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy'
import { generateId } from '../../shared/utils/index.ts'

/**
 * 实体公共基类：主键与创建 / 更新审计字段。
 *
 * 所有子表复用同一套主键生成规则（UUID v7）与时间戳维护逻辑。
 */
@Entity({ abstract: true })
export abstract class BaseEntity {
  /** 创建 / 更新时间由生命周期钩子维护，创建实体时无需传入 */
  [OptionalProps]?: 'createdAt' | 'updatedAt'

  @PrimaryKey({
    type: 'string',
    length: 36,
    onCreate: () => generateId(),
  })
  id!: string

  @Property({ type: 'string', nullable: true })
  createBy?: string | null

  @Property({
    type: 'datetime',
    onCreate: () => new Date(),
  })
  createdAt!: Date

  @Property({ type: 'string', nullable: true })
  updateBy?: string | null

  @Property({
    type: 'datetime',
    onCreate: () => new Date(),
    onUpdate: () => new Date(),
  })
  updatedAt!: Date
}
