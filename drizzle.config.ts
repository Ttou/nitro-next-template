import process from 'node:process'
import { defineConfig } from 'drizzle-kit'

/**
 * drizzle-kit 迁移配置：需要 DDL 权限，默认使用管理员账号。
 * 运行期服务使用的最小权限账号见 `.config.*.yaml` 的 `drizzle.connection`。
 */
export default defineConfig({
  dialect: 'mysql',
  schema: './db/schema/index.ts',
  out: './db/migrations',
  dbCredentials: {
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER ?? 'root',
    password: process.env.DB_PASSWORD ?? 'root',
    database: process.env.DB_NAME ?? 'nitro_template',
  },
})
