import type { Database } from '../database.ts'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { sysConfig } from '../schema/index.ts'

/** 固定初始密码：模板项目便于开箱即用，部署后应立即修改 */
const INIT_PASSWORD = '123456'

/**
 * 系统配置种子数据：初始化验证码、自助注册、密码策略等内置配置。
 *
 * 返回初始密码，供用户 Seeder 复用，避免两处不一致。
 */
export async function seedSysConfig(db: Database) {
  const initPassword = INIT_PASSWORD

  await db.insert(sysConfig).values([
    {
      configName: '登录验证码开关',
      configKey: 'sys.captcha.enabled',
      configValue: '1',
      isBuiltin: YesOrNoEnum.YES,
      isAvailable: YesOrNoEnum.YES,
      remark: '0-关闭，1-开启',
    },
    {
      configName: '验证码大小写敏感',
      configKey: 'sys.captcha.caseSensitive',
      configValue: '0',
      isBuiltin: YesOrNoEnum.YES,
      isAvailable: YesOrNoEnum.YES,
      remark: '0-不敏感，1-敏感',
    },
    {
      configName: '账号初始密码',
      configKey: 'sys.user.initPassword',
      configValue: initPassword,
      isBuiltin: YesOrNoEnum.YES,
      isAvailable: YesOrNoEnum.YES,
      remark: '固定初始密码，部署后请立即修改；该值在配置列表中以掩码展示',
    },
    {
      configName: '自助注册开关',
      configKey: 'sys.register.enabled',
      configValue: '1',
      isBuiltin: YesOrNoEnum.YES,
      isAvailable: YesOrNoEnum.YES,
      remark: '0-关闭，1-开启；开启后注册需通过邮箱激活',
    },
    {
      configName: '密码历史数量',
      configKey: 'sys.password.historyCount',
      configValue: '5',
      isBuiltin: YesOrNoEnum.YES,
      isAvailable: YesOrNoEnum.YES,
      remark: '禁止复用最近 N 次使用过的密码，0-不保留历史',
    },
    {
      configName: '密码有效期（天）',
      configKey: 'sys.password.expireDays',
      configValue: '90',
      isBuiltin: YesOrNoEnum.YES,
      isAvailable: YesOrNoEnum.YES,
      remark: '超过该天数需修改密码，0-永不过期',
    },
  ])

  return { initPassword }
}
