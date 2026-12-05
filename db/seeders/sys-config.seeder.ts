import type { Database } from '../database.ts'
import { randomInt } from 'node:crypto'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { sysConfig } from '../schema/index.ts'

/** 初始密码长度：落在密码策略的 8-32 位区间内 */
const INIT_PASSWORD_LENGTH = 16

/** 每类字符各取一个，保证满足「至少三类」的密码策略 */
const PASSWORD_CLASSES = [
  'ABCDEFGHJKLMNPQRSTUVWXYZ',
  'abcdefghijkmnopqrstuvwxyz',
  '23456789',
  '!@#$%&*',
]

/**
 * 生成随机初始密码
 *
 * 固定写死的弱口令会让所有照抄模板的部署共用同一套凭据，因此每次 seed 都随机生成，
 * 并由 `pnpm db:seed` 打印一次；管理员登录后应立即修改。
 */
function generateInitPassword(): string {
  const all = PASSWORD_CLASSES.join('')
  const chars = PASSWORD_CLASSES.map(classChars => classChars[randomInt(classChars.length)])

  while (chars.length < INIT_PASSWORD_LENGTH) {
    chars.push(all[randomInt(all.length)])
  }

  // Fisher-Yates 洗牌：否则前四位永远是固定顺序的类别
  for (let index = chars.length - 1; index > 0; index--) {
    const swap = randomInt(index + 1)
    const current = chars[index]!
    chars[index] = chars[swap]!
    chars[swap] = current
  }

  return chars.join('')
}

/**
 * 系统配置种子数据：初始化验证码、自助注册、密码策略等内置配置。
 *
 * 返回初始密码，供用户 Seeder 复用，避免两处不一致。
 */
export async function seedSysConfig(db: Database) {
  const initPassword = generateInitPassword()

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
      remark: '每次 seed 随机生成；该值在配置列表中以掩码展示',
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
