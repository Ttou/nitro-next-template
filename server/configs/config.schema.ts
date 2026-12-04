import { z } from 'zod'

/** TCP 端口 */
const portSchema = z.number().int().min(1).max(65535)

/** SMTP 连接信息，密码只允许来自环境变量覆盖 */
const smtpSchema = z.object({
  host: z.string().min(1),
  port: portSchema.default(465),
  secure: z.boolean().default(true),
  user: z.string().min(1),
  pass: z.string().min(1),
})

/**
 * 邮件配置：开发态日志传输，生产 smtp；
 * smtp 模式下连接信息与站点地址必填，缺失即启动失败
 */
const mailSchema = z.object({
  transport: z.enum(['log', 'smtp']).default('log'),
  from: z.string().min(1).default('Nitro Template <no-reply@example.com>'),
  replyTo: z.string().min(1).optional(),
  /** 站点地址，邮件链接以此拼接；smtp 模式下必填 */
  publicUrl: z.string().default(''),
  /** 模板目录，相对路径以运行目录为基准 */
  templateDir: z.string().min(1).default('resource/mail/templates'),
  smtp: smtpSchema.optional(),
}).superRefine((mail, ctx) => {
  if (mail.transport !== 'smtp') {
    return
  }
  if (!mail.smtp) {
    ctx.addIssue({
      code: 'custom',
      path: ['smtp'],
      message: 'smtp 传输必须提供 smtp 连接配置',
    })
  }
  if (!mail.publicUrl) {
    ctx.addIssue({
      code: 'custom',
      path: ['publicUrl'],
      message: 'smtp 传输必须配置 publicUrl（APP_PUBLIC_URL）',
    })
  }
})

/** 对象存储连接信息，访问密钥只允许来自环境变量覆盖 */
const storageS3Schema = z.object({
  endpoint: z.string().min(1),
  /** 浏览器可访问的公开地址，仅 public 前缀匿名可读 */
  publicUrl: z.string().min(1),
  bucket: z.string().min(1),
  region: z.string().min(1).default('us-east-1'),
  accessKeyId: z.string().min(1).default('rustfsadmin'),
  secretAccessKey: z.string().min(1).default('rustfsadmin'),
})

/** 孤儿文件清理任务配置，默认关闭且只统计不删除 */
const storageCleanupSchema = z.object({
  enabled: z.boolean().default(false),
  /** 执行间隔，vercel/ms 格式 */
  every: z.string().min(1).default('1d'),
  retentionDays: z.number().int().min(0).default(7),
  dryRun: z.boolean().default(true),
})

/**
 * 队列消费者开关
 *
 * 默认跟随进程启动，单容器部署无需额外配置；
 * 拆分为独立 worker 容器时，Web 侧用 `WORKER_ENABLED=false` 关掉，
 * 由 worker 容器（同一镜像、不映射端口）承担消费。
 */
const workerSchema = z.object({
  enabled: z.boolean().default(true),
})

/**
 * 根目录 `.config.{dev,prod}.yaml` 的形状与启动期校验。
 *
 * 环境变量覆盖在 `server/compat/config.ts` 合并后再过一遍该校验，
 * 因此这里的必填约束同时覆盖 YAML 与覆盖值。
 */
export const appConfigSchema = z.object({
  'appName': z.string().min(1).default('nitro_template'),
  'redis': z.object({
    host: z.string().min(1),
    port: portSchema,
    db: z.number().int().min(0),
    password: z.string().min(1).optional(),
  }),
  'drizzle': z.object({
    connection: z.object({
      host: z.string().min(1),
      port: portSchema,
      user: z.string().min(1),
      password: z.string().optional(),
      database: z.string().min(1),
    }),
    debug: z.boolean().default(false),
  }),
  'mail': mailSchema,
  'storage': z.object({
    s3: storageS3Schema,
  }),
  'storage-cleanup': storageCleanupSchema,
  'worker': workerSchema,
})

export type AppConfig = z.infer<typeof appConfigSchema>
