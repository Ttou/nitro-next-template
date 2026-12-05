import type { Database } from '~server/core/database'
import type { MailSendResult } from '~server/lib/mail/mailable'
import type { EnqueueMailInput } from '~server/lib/mail/mails'
import type { FindSystemMailLogPageReqDto, RemoveReqDto } from '~shared/dtos'
import { and, count, desc, eq, gte, inArray, like, lte } from 'drizzle-orm'
import { sysMailLog } from '~db/schema'
import { Component } from '~server/container/component'
import { parseFilterTime } from '~server/lib/date-range'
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

/** 邮件发送日志：入队、状态流转与查询 */
export class MailLogService extends Component<{ db: Database }> {
  static override readonly key = 'mailLog'
  static override readonly order = 260

  /** 入队前先落一条待发送日志，记录收件人与模板 */
  async createQueued(input: EnqueueMailInput, template: string) {
    const id = generateId()

    await this.deps.db.client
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
  async setSubject(id: string, subject: string) {
    await this.deps.db.client
      .update(sysMailLog)
      .set({ subject })
      .where(eq(sysMailLog.id, id))
  }

  /** 标记为发送中，并记录第几次尝试 */
  async markSending(id: string, attempts: number) {
    await this.deps.db.client
      .update(sysMailLog)
      .set({
        status: MailStatusEnum.SENDING,
        attempts,
        errorMsg: null,
      })
      .where(eq(sysMailLog.id, id))
  }

  /** 标记发送成功，记录服务商返回的消息 ID 与发送时间 */
  async markSent(id: string, result: MailSendResult) {
    await this.deps.db.client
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
  async markFailed(id: string, error: unknown, attempts?: number) {
    await this.deps.db.client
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
  async findPage(dto: FindSystemMailLogPageReqDto) {
    const { page, pageSize, ...remainingFields } = dto
    const db = this.deps.db.client

    const where = and(
      remainingFields.toAddress
        ? like(sysMailLog.toAddress, `%${remainingFields.toAddress}%`)
        : undefined,
      remainingFields.mailType
        ? eq(sysMailLog.mailType, remainingFields.mailType)
        : undefined,
      remainingFields.status
        ? eq(sysMailLog.status, remainingFields.status)
        : undefined,
      remainingFields.beginTime
        ? and(gte(sysMailLog.createdAt, parseFilterTime(remainingFields.beginTime, 'begin')), remainingFields.endTime
            ? lte(sysMailLog.createdAt, parseFilterTime(remainingFields.endTime, 'end'))
            : undefined)
        : undefined,
    )

    const [data, [totalRow]] = await Promise.all([
      db
        .select()
        .from(sysMailLog)
        .where(where)
        .orderBy(desc(sysMailLog.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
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
  async remove(dto: RemoveReqDto) {
    await this.deps.db.client
      .delete(sysMailLog)
      .where(inArray(sysMailLog.id, dto.ids))
  }
}
