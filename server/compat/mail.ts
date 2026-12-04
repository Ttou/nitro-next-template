import type { IMailTypeEnum } from '~shared/enums'
import { env } from 'node:process'
import { eq } from 'drizzle-orm'
import { sysMailLog } from '~db/schema'
import { APP_ENV, AppEnvEnum } from '~server/enums'
import { MailStatusEnum } from '~shared/enums'
import { generateId } from '~shared/utils'
import { db } from './db'
import { mailQueue } from './queues'

/** 主题与模板名与 Nest MAIL_REGISTRY / 邮件类保持一致，队列任务由 Nest 消费者渲染发送 */
const MAIL_REGISTRY: Record<IMailTypeEnum, { subject: string, template: string }> = {
  resetPassword: { subject: '重置密码', template: 'reset-password' },
  userCreated: { subject: '账号已创建', template: 'user-created' },
  verifyEmail: { subject: '激活账号', template: 'verify-email' },
  test: { subject: '邮件服务测试', template: 'test' },
}

export interface EnqueueMailInput {
  mailType: IMailTypeEnum
  to: string | string[]
  cc?: string[]
  bcc?: string[]
  locale?: string
  data: unknown
  bizType?: string
  bizId?: string
}

function joinAddress(value: string | string[]) {
  return Array.isArray(value)
    ? value.join(',')
    : value
}

/** 与 createMailConfig 一致：dev 缺省指向本地前端，prod 必须显式配置 */
export function getPublicUrl(): string {
  const url = env.APP_PUBLIC_URL
    || (APP_ENV === AppEnvEnum.DEV
      ? 'http://localhost:3000'
      : '')

  if (!url) {
    throw new Error('缺少 APP_PUBLIC_URL 配置：自助注册与找回密码需要生成邮件链接')
  }

  return url
}

/** 业务邮件入口：先落发送日志，再投递 mail 队列；渲染与发送由 Nest 消费者完成 */
export async function enqueueMail(input: EnqueueMailInput) {
  const entry = MAIL_REGISTRY[input.mailType]
  const logId = generateId()

  await db
    .insert(sysMailLog)
    .values({
      id: logId,
      mailType: input.mailType,
      toAddress: joinAddress(input.to),
      ccAddress: input.cc?.length
        ? input.cc.join(',')
        : null,
      bccAddress: input.bcc?.length
        ? input.bcc.join(',')
        : null,
      subject: entry.subject,
      template: entry.template,
      status: MailStatusEnum.QUEUED,
      attempts: 0,
      bizType: input.bizType ?? null,
      bizId: input.bizId ?? null,
    })

  try {
    await mailQueue.add('send', {
      ...input,
      logId,
    }, {
      jobId: logId,
    })
  }
  catch (error) {
    await db
      .update(sysMailLog)
      .set({
        status: MailStatusEnum.FAILED,
        errorMsg: error instanceof Error
          ? error.message.slice(0, 2000)
          : String(error),
      })
      .where(eq(sysMailLog.id, logId))
    throw error
  }

  return logId
}
