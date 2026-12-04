import { z } from 'zod'

/** TCP 端口 */
const portSchema = z.number().int().min(1).max(65535)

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
})

export type AppConfig = z.infer<typeof appConfigSchema>
