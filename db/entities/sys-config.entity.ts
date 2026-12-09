import type { Opt } from '@mikro-orm/core'
import type { IYesOrNoEnum } from '../../shared/enums/index.ts'
import { Entity, Enum, Property } from '@mikro-orm/decorators/legacy'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 系统配置表 sys_config：键值对形式的运行时配置。
 *
 * configKey 全局唯一，代码按 key 读取；内置配置（isBuiltin）不允许在界面上删除。
 */
@Entity({ tableName: 'sys_config' })
export class SysConfigEntity extends BaseEntity {
  /** 配置键，全局唯一，代码中按它读取配置 */
  @Property({ type: 'string', unique: true })
  configKey!: string

  @Property({ type: 'string' })
  configName!: string

  @Property({ type: 'string' })
  configValue!: string

  /** 系统预置的内置配置，界面不允许删除 */
  @Enum({
    items: () => YesOrNoEnumValues,
  })
  isBuiltin!: IYesOrNoEnum

  @Enum({
    items: () => YesOrNoEnumValues,
  })
  isAvailable!: IYesOrNoEnum

  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.NO,
  })
  isDelete!: Opt<IYesOrNoEnum>

  @Property({ type: 'string', nullable: true })
  remark?: string | null
}
