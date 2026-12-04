import type { RedisModuleOptions } from '@nestjs-modules/ioredis'
import type { BullRootModuleOptions } from '@nestjs/bullmq'
import type { StorageModuleOptions } from '@nestjs/storage'
import type { XltTokenModuleOptions } from '@xlt-token/nestjs'
import type { StringValue } from 'ms'
import type { ClsModuleFactoryOptions } from 'nestjs-cls'
import type { Params as LoggerModuleOptions } from 'nestjs-pino'
import type { AlovaModuleOptions } from '~nestjs-modules/alova'
import type { CacheModuleOptions } from '~nestjs-modules/cache'
import type { CaptchaModuleOptions } from '~nestjs-modules/captcha'
import type { ExcelModuleOptions } from '~nestjs-modules/excel'
import type { HashModuleOptions } from '~nestjs-modules/hash'

/**
 * 应用配置的类型定义集合。
 *
 * 这里只描述各配置块的结构，具体取值在 `configuration.ts` 中按环境生成。
 */
export interface ISharedConfig {
  appName: string
  redis: {
    host: string
    port: number
    db: number
    /** 生产环境 Redis 密码，未设置时不鉴权 */
    password?: string
  }
}

export interface IAuthConfig {
  /** 登录密码加密用的 RSA 公钥（PEM），下发给前端加密明文密码 */
  publicKey: string
  /** 与公钥配对的 RSA 私钥（PEM），仅服务端持有用于解密 */
  privateKey: string
}

/**
 * 孤儿文件清理任务配置
 *
 * 「孤儿」包含两类：存储里存在但库里没有记录的对象，以及库里有记录但存储里已不存在的行。
 */
export interface IStorageCleanupConfig {
  /** 是否注册定时任务，默认 false（需显式开启） */
  enabled: boolean
  /** 执行间隔，vercel/ms 格式，如 `1d`、`6h` */
  every: StringValue
  /** 保留天数：早于该时间的孤儿才会被处理，给晚到的业务引用留缓冲 */
  retentionDays: number
  /** 只统计不删除，默认 true */
  dryRun: boolean
}

/**
 * 全局接口限流配置
 */
/**
 * 数据库连接配置
 */
export interface IDrizzleConfig {
  connection: {
    host: string
    port: number
    user: string
    password: string
    database: string
  }
  /** 开发环境打印 SQL */
  debug: boolean
}

/**
 * 全局配置总表，键名为 Nest 配置命名空间（与 `configuration.ts` 的返回值一一对应）
 */
export interface IConfig {
  'auth': IAuthConfig
  'alova': AlovaModuleOptions
  'bull': BullRootModuleOptions
  'cache': CacheModuleOptions
  'captcha': CaptchaModuleOptions
  'cls': ClsModuleFactoryOptions
  'drizzle': IDrizzleConfig
  'excel': ExcelModuleOptions
  'hash': HashModuleOptions
  'logger': LoggerModuleOptions
  'redis': RedisModuleOptions
  'storage': StorageModuleOptions
  'storage-cleanup': IStorageCleanupConfig
  'xlt-token': XltTokenModuleOptions
}
