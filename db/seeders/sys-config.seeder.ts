import type { Dictionary, EntityManager } from '@mikro-orm/core'
import { Seeder } from '@mikro-orm/seeder'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { SysConfigEntity } from '../entities/index.ts'

export class SysConfigSeeder extends Seeder {
  run(em: EntityManager, context: Dictionary) {
    const initPassword = '123456'
    context.initPassword = initPassword

    em.create(SysConfigEntity, {
      configName: '登录验证码开关',
      configKey: 'sys.captcha.enabled',
      configValue: '1',
      isBuiltin: YesOrNoEnum.YES,
      isAvailable: YesOrNoEnum.YES,
      remark: '0-关闭，1-开启',
    })
    em.create(SysConfigEntity, {
      configName: '验证码大小写敏感',
      configKey: 'sys.captcha.caseSensitive',
      configValue: '0',
      isBuiltin: YesOrNoEnum.YES,
      isAvailable: YesOrNoEnum.YES,
      remark: '0-不敏感，1-敏感',
    })
    em.create(SysConfigEntity, {
      configName: '账号初始密码',
      configKey: 'sys.user.initPassword',
      configValue: initPassword,
      isBuiltin: YesOrNoEnum.YES,
      isAvailable: YesOrNoEnum.YES,
    })
    em.create(SysConfigEntity, {
      configName: '自助注册开关',
      configKey: 'sys.register.enabled',
      configValue: '1',
      isBuiltin: YesOrNoEnum.YES,
      isAvailable: YesOrNoEnum.YES,
      remark: '0-关闭，1-开启；开启后注册需通过邮箱激活',
    })
    em.create(SysConfigEntity, {
      configName: '密码历史数量',
      configKey: 'sys.password.historyCount',
      configValue: '5',
      isBuiltin: YesOrNoEnum.YES,
      isAvailable: YesOrNoEnum.YES,
      remark: '禁止复用最近 N 次使用过的密码，0-不保留历史',
    })
    em.create(SysConfigEntity, {
      configName: '密码有效期（天）',
      configKey: 'sys.password.expireDays',
      configValue: '90',
      isBuiltin: YesOrNoEnum.YES,
      isAvailable: YesOrNoEnum.YES,
      remark: '超过该天数需修改密码，0-永不过期',
    })
  }
}
