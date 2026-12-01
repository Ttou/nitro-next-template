import { defineEntity, p } from '@mikro-orm/core'
import { generateId } from '../../shared/utils/index.ts'

/**
 * 实体公共基类：主键与创建 / 更新审计字段。
 *
 * 所有子表复用同一套主键生成规则（UUID v7）与时间戳维护逻辑。
 */
const BaseEntitySchema = defineEntity({
  name: 'BaseEntity',
  abstract: true,
  properties: {
    // 与原来 `type: 'uuid'` 一致：MySQL 里是 varchar(36)
    id: p.string().primary().length(36).onCreate(() => generateId()),
    createBy: p.string().nullable(),
    createdAt: p.datetime().onCreate(() => new Date()),
    updateBy: p.string().nullable(),
    updatedAt: p.datetime().onCreate(() => new Date()).onUpdate(() => new Date()),
  },
})

/** 公共字段基类，抽象实体，不单独映射数据表 */
export class BaseEntity extends BaseEntitySchema.class {}

BaseEntitySchema.setClass(BaseEntity)
