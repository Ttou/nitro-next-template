import { defineEntity, p } from '@mikro-orm/core'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 系统配置表 sys_config：键值对形式的运行时配置。
 *
 * configKey 全局唯一，代码按 key 读取；内置配置（isBuiltin）不允许在界面上删除。
 */
const SysConfigEntitySchema = defineEntity({
  name: 'SysConfigEntity',
  tableName: 'sys_config',
  extends: BaseEntity,
  properties: {
    /** 配置键，全局唯一，代码中按它读取配置 */
    configKey: p.string().unique(),
    configName: p.string(),
    configValue: p.string(),
    /** 系统预置的内置配置，界面不允许删除 */
    isBuiltin: p.enum(YesOrNoEnumValues),
    isAvailable: p.enum(YesOrNoEnumValues),
    isDelete: p.enum(YesOrNoEnumValues).default(YesOrNoEnum.NO),
    remark: p.string().nullable(),
  },
})

export class SysConfigEntity extends SysConfigEntitySchema.class {}

SysConfigEntitySchema.setClass(SysConfigEntity)
