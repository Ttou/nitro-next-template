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

/**
 * 根目录 `.config.{dev,prod}.yaml` 的形状与启动期校验。
 *
 * 环境变量覆盖在 `server/compat/config.ts` 合并后再过一遍该校验，
 * 因此这里的必填约束同时覆盖 YAML 与覆盖值。
 */
export const appConfigSchema = z.object({
  appName: z.string().min(1).default('nitro_template'),
  redis: z.object({
    host: z.string().min(1),
    port: portSchema,
    db: z.number().int().min(0),
    password: z.string().min(1).optional(),
  }),
  drizzle: z.object({
    connection: z.object({
      host: z.string().min(1),
      port: portSchema,
      user: z.string().min(1),
      password: z.string().optional(),
      database: z.string().min(1),
    }),
    debug: z.boolean().default(false),
  }),
  mail: mailSchema,
})

export type AppConfig = z.infer<typeof appConfigSchema>
