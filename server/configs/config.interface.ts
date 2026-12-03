import type { BullBoardModuleOptions } from '@bull-board/nestjs'
import type { RedisModuleOptions } from '@nestjs-modules/ioredis'
import type { BullRootModuleOptions } from '@nestjs/bullmq'
import type { MailRetryOptions, SmtpTransportOptions } from '@nestjs/mail'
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
  /** /health 与 /bull-ui 的 Basic Auth 凭证；未配置时 /bull-ui 拒绝所有访问 */
  basicAuth?: {
    user: string
    pass: string
  }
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
export interface IRateLimitConfig {
  /** 单个窗口内允许的请求数 */
  limit: number
  /** 固定窗口时长（秒） */
  windowSeconds: number
}

/**
 * 邮件服务配置
 *
 * 开发环境默认用日志传输，不真实发信；生产必须提供完整 SMTP 与站点地址。
 */
export interface IMailConfig {
  /** 传输方式：开发用 log，生产用 smtp */
  transport: 'log' | 'smtp'
  /** 默认发件人，如 `Nitro Template <no-reply@example.com>` */
  from: string
  /** 默认 Reply-To */
  replyTo?: string
  /** 站点地址，邮件内的链接以此拼接，避免 Host 头注入 */
  publicUrl: string
  /** 模板目录（绝对路径） */
  templateDir: string
  /** 内置重试；队列模式下关闭，由 BullMQ 统一重试 */
  retry: false | MailRetryOptions
  smtp?: SmtpTransportOptions
}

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
  'bull-board': BullBoardModuleOptions
  'cache': CacheModuleOptions
  'captcha': CaptchaModuleOptions
  'cls': ClsModuleFactoryOptions
  'drizzle': IDrizzleConfig
  'excel': ExcelModuleOptions
  'hash': HashModuleOptions
  'logger': LoggerModuleOptions
  'mail': IMailConfig
  'redis': RedisModuleOptions
  'rate-limit': IRateLimitConfig
  'storage': StorageModuleOptions
  'storage-cleanup': IStorageCleanupConfig
  'xlt-token': XltTokenModuleOptions
}
