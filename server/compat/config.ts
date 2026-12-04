import type { AppConfig } from '~server/configs/config.schema'
import { cwd, env } from 'node:process'
import { loadConfig } from 'c12'
import { appConfigSchema } from '~server/configs/config.schema'
import { APP_ENV, AppEnvEnum } from '~server/enums'
import { logger } from './logger'

const appEnv = APP_ENV === AppEnvEnum.PROD
  ? 'prod'
  : 'dev'

/** 未设置或空串视为未覆盖 */
function readEnv(name: string): string | undefined {
  const value = env[name]
  return value === undefined || value === ''
    ? undefined
    : value
}

function readEnvNumber(name: string): number | undefined {
  const value = readEnv(name)
  return value === undefined
    ? undefined
    : Number(value)
}

/** 环境变量 > YAML：只构造实际设置的字段，交给 c12 的 defu 合并 */
function envOverrides(): Record<string, unknown> {
  const appName = readEnv('APP_NAME')

  const redis: Record<string, unknown> = {}
  const redisHost = readEnv('REDIS_HOST')
  const redisPort = readEnvNumber('REDIS_PORT')
  const redisDb = readEnvNumber('REDIS_DB')
  const redisPassword = readEnv('REDIS_PASSWORD')
  if (redisHost !== undefined) {
    redis.host = redisHost
  }
  if (redisPort !== undefined) {
    redis.port = redisPort
  }
  if (redisDb !== undefined) {
    redis.db = redisDb
  }
  if (redisPassword !== undefined) {
    redis.password = redisPassword
  }

  const connection: Record<string, unknown> = {}
  const dbHost = readEnv('DB_HOST')
  const dbPort = readEnvNumber('DB_PORT')
  const dbUser = readEnv('DB_USER')
  const dbPassword = readEnv('DB_PASSWORD')
  const dbName = readEnv('DB_NAME')
  if (dbHost !== undefined) {
    connection.host = dbHost
  }
  if (dbPort !== undefined) {
    connection.port = dbPort
  }
  if (dbUser !== undefined) {
    connection.user = dbUser
  }
  if (dbPassword !== undefined) {
    connection.password = dbPassword
  }
  if (dbName !== undefined) {
    connection.database = dbName
  }

  const mail: Record<string, unknown> = {}
  const mailTransport = readEnv('MAIL_TRANSPORT')
  const mailFrom = readEnv('MAIL_FROM')
  const mailReplyTo = readEnv('MAIL_REPLY_TO')
  const mailTemplateDir = readEnv('MAIL_TEMPLATE_DIR')
  const publicUrl = readEnv('APP_PUBLIC_URL')
  if (mailTransport !== undefined) {
    mail.transport = mailTransport
  }
  if (mailFrom !== undefined) {
    mail.from = mailFrom
  }
  if (mailReplyTo !== undefined) {
    mail.replyTo = mailReplyTo
  }
  if (mailTemplateDir !== undefined) {
    mail.templateDir = mailTemplateDir
  }
  if (publicUrl !== undefined) {
    mail.publicUrl = publicUrl
  }

  const smtp: Record<string, unknown> = {}
  const smtpHost = readEnv('MAIL_HOST')
  const smtpPort = readEnvNumber('MAIL_PORT')
  const smtpSecure = readEnv('MAIL_SECURE')
  const smtpUser = readEnv('MAIL_USER')
  const smtpPass = readEnv('MAIL_PASS')
  if (smtpHost !== undefined) {
    smtp.host = smtpHost
  }
  if (smtpPort !== undefined) {
    smtp.port = smtpPort
  }
  if (smtpSecure !== undefined) {
    smtp.secure = smtpSecure === 'true'
  }
  if (smtpUser !== undefined) {
    smtp.user = smtpUser
  }
  if (smtpPass !== undefined) {
    smtp.pass = smtpPass
  }
  if (Object.keys(smtp).length > 0) {
    mail.smtp = smtp
  }

  const s3: Record<string, unknown> = {}
  const s3Endpoint = readEnv('S3_ENDPOINT')
  const s3PublicUrl = readEnv('S3_PUBLIC_URL')
  const s3Bucket = readEnv('S3_BUCKET')
  const s3Region = readEnv('S3_REGION')
  const s3AccessKey = readEnv('S3_ACCESS_KEY')
  const s3SecretKey = readEnv('S3_SECRET_KEY')
  if (s3Endpoint !== undefined) {
    s3.endpoint = s3Endpoint
  }
  if (s3PublicUrl !== undefined) {
    s3.publicUrl = s3PublicUrl
  }
  if (s3Bucket !== undefined) {
    s3.bucket = s3Bucket
  }
  if (s3Region !== undefined) {
    s3.region = s3Region
  }
  if (s3AccessKey !== undefined) {
    s3.accessKeyId = s3AccessKey
  }
  if (s3SecretKey !== undefined) {
    s3.secretAccessKey = s3SecretKey
  }

  const storageCleanup: Record<string, unknown> = {}
  const cleanupEnabled = readEnv('STORAGE_CLEANUP_ENABLED')
  const cleanupEvery = readEnv('STORAGE_CLEANUP_EVERY')
  const cleanupRetentionDays = readEnvNumber('STORAGE_CLEANUP_RETENTION_DAYS')
  const cleanupDryRun = readEnv('STORAGE_CLEANUP_DRY_RUN')
  if (cleanupEnabled !== undefined) {
    storageCleanup.enabled = cleanupEnabled === 'true'
  }
  if (cleanupEvery !== undefined) {
    storageCleanup.every = cleanupEvery
  }
  if (cleanupRetentionDays !== undefined) {
    storageCleanup.retentionDays = cleanupRetentionDays
  }
  if (cleanupDryRun !== undefined) {
    storageCleanup.dryRun = cleanupDryRun !== 'false'
  }

  return {
    ...(appName !== undefined
      ? { appName }
      : {}),
    ...(Object.keys(redis).length > 0
      ? { redis }
      : {}),
    ...(Object.keys(connection).length > 0
      ? {
          drizzle: { connection },
        }
      : {}),
    ...(Object.keys(mail).length > 0
      ? { mail }
      : {}),
    ...(Object.keys(s3).length > 0
      ? {
          storage: { s3 },
        }
      : {}),
    ...(Object.keys(storageCleanup).length > 0
      ? { 'storage-cleanup': storageCleanup }
      : {}),
  }
}

const { config, configFile } = await loadConfig<AppConfig>({
  cwd: cwd(),
  // 不带扩展名，由 c12 按 .yaml/.yml 等扩展名探测
  configFile: `.config.${appEnv}`,
  // 生产缺少配置文件必须启动失败；开发文件入库，缺失同样应尽快暴露
  configFileRequired: true,
  // 环境切换靠文件名而非 $dev/$prod 键
  envName: false,
  dotenv: false,
  rcFile: false,
  packageJson: false,
  // 覆盖值是局部片段，最终由 c12 与 YAML 合并后再经 schema 校验
  overrides: envOverrides() as AppConfig,
  schema: appConfigSchema,
})

logger.info(`[config] env=${appEnv} file=${configFile ?? '(none)'}`)

export function getConfig(): AppConfig {
  return config
}
