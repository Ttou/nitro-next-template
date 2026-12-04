import type { MailSendResult } from '~server/lib/mail/mailable'
import type { EnqueueMailInput } from '~server/lib/mail/mails'
import type { FindSystemMailLogPageReqDto, RemoveReqDto } from '~shared/dtos'
import { and, count, desc, eq, gte, inArray, like, lte } from 'drizzle-orm'
import { sysMailLog } from '~db/schema'
import { getDb } from '~server/infra/providers/db'
import { MailStatusEnum } from '~shared/enums'
import { generateId } from '~shared/utils'

/** 收件人可能是单个地址或地址数组，日志里统一用逗号分隔 */
function joinAddress(value: string | string[]) {
  return Array.isArray(value)
    ? value.join(',')
    : value
}

/** 失败原因截断，避免超长堆栈撑爆日志表 */
function truncateError(error: unknown) {
  const message = error instanceof Error
    ? error.message
    : String(error)

  return message.length > 2000
    ? `${message.slice(0, 2000)}...(truncated)`
    : message
}

/** 入队前先落一条待发送日志，记录收件人与模板 */
export async function createQueuedLog(input: EnqueueMailInput, template: string) {
  const id = generateId()

  await getDb()
    .insert(sysMailLog)
    .values({
      id,
      mailType: input.mailType,
      toAddress: joinAddress(input.to),
      ccAddress: input.cc?.length
        ? input.cc.join(',')
        : null,
      bccAddress: input.bcc?.length
        ? input.bcc.join(',')
        : null,
      subject: null,
      template,
      status: MailStatusEnum.QUEUED,
      attempts: 0,
      bizType: input.bizType ?? null,
      bizId: input.bizId ?? null,
    })

  return { id }
}

/** 渲染完成后回填邮件主题 */
export async function setMailLogSubject(id: string, subject: string) {
  await getDb()
    .update(sysMailLog)
    .set({ subject })
    .where(eq(sysMailLog.id, id))
}

/** 标记为发送中，并记录第几次尝试 */
export async function markMailLogSending(id: string, attempts: number) {
  await getDb()
    .update(sysMailLog)
    .set({
      status: MailStatusEnum.SENDING,
      attempts,
      errorMsg: null,
    })
    .where(eq(sysMailLog.id, id))
}

/** 标记发送成功，记录服务商返回的消息 ID 与发送时间 */
export async function markMailLogSent(id: string, result: MailSendResult) {
  await getDb()
    .update(sysMailLog)
    .set({
      status: MailStatusEnum.SENT,
      attempts: result.attempts,
      messageId: result.messageId,
      providerMessageId: result.providerMessageId ?? null,
      sentAt: new Date(),
      errorMsg: null,
    })
    .where(eq(sysMailLog.id, id))
}

/** 标记发送失败，失败原因会截断后保存 */
export async function markMailLogFailed(id: string, error: unknown, attempts?: number) {
  await getDb()
    .update(sysMailLog)
    .set({
      status: MailStatusEnum.FAILED,
      errorMsg: truncateError(error),
      ...(attempts === undefined
        ? {}
        : { attempts }),
    })
    .where(eq(sysMailLog.id, id))
}

/** 分页查询邮件日志，支持按收件人、类型、状态与时间范围过滤 */
export async function findMailLogPage(dto: FindSystemMailLogPageReqDto) {
  const { page, pageSize, ...rest } = dto

  const where = and(
    rest.toAddress
      ? like(sysMailLog.toAddress, `%${rest.toAddress}%`)
      : undefined,
    rest.mailType
      ? eq(sysMailLog.mailType, rest.mailType)
      : undefined,
    rest.status
      ? eq(sysMailLog.status, rest.status)
      : undefined,
    rest.beginTime
      ? and(gte(sysMailLog.createdAt, new Date(rest.beginTime)), rest.endTime
          ? lte(sysMailLog.createdAt, new Date(rest.endTime))
          : undefined)
      : undefined,
  )

  const [data, [totalRow]] = await Promise.all([
    getDb()
      .select()
      .from(sysMailLog)
      .where(where)
      .orderBy(desc(sysMailLog.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    getDb()
      .select({
        value: count(),
      })
      .from(sysMailLog)
      .where(where),
  ])

  return {
    page,
    pageSize,
    data,
    total: totalRow?.value ?? 0,
  }
}

/** 批量删除邮件日志 */
export async function removeMailLogs(dto: RemoveReqDto) {
  await getDb()
    .delete(sysMailLog)
    .where(inArray(sysMailLog.id, dto.ids))
}
