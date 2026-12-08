import type { MailSendResult } from '@nestjs/mail'
import type { FindSystemMailLogPageReqDto, RemoveReqDto } from '~shared/dtos'
import type { EnqueueMailInput } from './mail.types'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable } from '@nestjs/common'
import { SysMailLogEntity } from '~db/entities'
import { MailStatusEnum } from '~shared/enums'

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

/**
 * 邮件发送日志服务：记录每封邮件的收件人、模板与发送结果，供后台查询与失败排查
 */
@Injectable()
export class MailLogService {
  constructor(private em: EntityManager) {}

  /** 入队前先落一条待发送日志，记录收件人与模板 */
  async createQueued(input: EnqueueMailInput, template: string) {
    const em = this.em.fork()
    const log = em.create(SysMailLogEntity, {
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

    await em.persist(log).flush()

    return log
  }

  /** 渲染完成后回填邮件主题 */
  async setSubject(id: string, subject: string) {
    await this.em.fork().nativeUpdate(SysMailLogEntity, { id }, { subject })
  }

  /** 标记为发送中，并记录第几次尝试 */
  async markSending(id: string, attempts: number) {
    await this.em.fork().nativeUpdate(SysMailLogEntity, { id }, {
      status: MailStatusEnum.SENDING,
      attempts,
      errorMsg: null,
    })
  }

  /** 标记发送成功，记录服务商返回的消息 ID 与发送时间 */
  async markSent(id: string, result: MailSendResult) {
    await this.em.fork().nativeUpdate(SysMailLogEntity, { id }, {
      status: MailStatusEnum.SENT,
      attempts: result.attempts,
      messageId: result.messageId,
      providerMessageId: result.providerMessageId ?? null,
      sentAt: new Date(),
      errorMsg: null,
    })
  }

  /** 标记发送失败，失败原因会截断后保存 */
  async markFailed(id: string, error: unknown, attempts?: number) {
    await this.em.fork().nativeUpdate(SysMailLogEntity, { id }, {
      status: MailStatusEnum.FAILED,
      errorMsg: truncateError(error),
      ...(attempts === undefined
        ? {}
        : { attempts }),
    })
  }

  /** 分页查询邮件日志，支持按收件人、类型、状态与时间范围过滤 */
  async findPage(dto: FindSystemMailLogPageReqDto) {
    const { page, pageSize, ...rest } = dto

    const [data, total] = await this.em.findAndCount(SysMailLogEntity, {
      $and: [
        {
          toAddress: rest.toAddress
            ? { $like: `%${rest.toAddress}%` }
            : {},
        },
        {
          mailType: rest.mailType
            ? { $eq: rest.mailType }
            : {},
        },
        {
          status: rest.status
            ? { $eq: rest.status }
            : {},
        },
        {
          createdAt: rest.beginTime
            ? { $gte: rest.beginTime, $lte: rest.endTime }
            : {},
        },
      ],
    }, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: { createdAt: 'desc' },
    })

    return { page, pageSize, data, total }
  }

  /** 批量删除邮件日志 */
  async remove(dto: RemoveReqDto) {
    await this.em.nativeDelete(SysMailLogEntity, {
      id: { $in: dto.ids },
    })
  }
}
