import type { TransactionalAdapterMikroOrm } from '~server/customs'
/**
 * 当前用户服务：个人信息读写、通知已读状态维护与密码修改。
 */
import type { FindCurrentUserNoticePageReqDto, ReadCurrentUserNoticesReqDto, UpdateCurrentUserPasswordReqDto, UpdateCurrentUserProfileReqDto, VerifyCurrentUserPasswordReqDto } from '~shared/dtos'
import { serialize, wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysNoticeEntity, SysNoticeReadEntity, SysUserEntity } from '~db/entities'
import { HashService } from '~nestjs-modules/hash'
import { ErrorEnum } from '~server/constants'
import { ContextService } from '~server/modules/context'
import { PasswordPolicyService } from '~server/modules/password'
import { NoticeStatusEnum, YesOrNoEnum } from '~shared/enums'

/** 当前用户自助服务 */
@Injectable()
export class CurrentUserService {
  constructor(
    private hashService: HashService,
    private contextService: ContextService,
    private passwordPolicyService: PasswordPolicyService,
    private em: EntityManager,
    private transactionHost: TransactionHost<TransactionalAdapterMikroOrm>,
  ) {}

  /** 聚合用户、角色菜单与部门信息，附带密码是否已过期的标记 */
  async getInfo() {
    const currentUser = this.contextService.getCurrentUser()

    const userInfo = await this.em.findOne(SysUserEntity, {
      userName: { $eq: currentUser.userName },
    }, {
      populate: ['roles.menus', 'depts'],
      exclude: ['password'],
    })

    return {
      ...serialize(userInfo!, {
        populate: ['roles.menus', 'depts'],
      }),
      passwordExpired: this.contextService.getCurrentUser().passwordExpired,
    }
  }

  /** 仅返回基础资料，不含角色与部门等关联数据 */
  async getProfile() {
    const currentUser = this.contextService.getCurrentUser()

    const userProfile = await this.em.findOne(SysUserEntity, {
      id: { $eq: currentUser.id },
    }, {
      exclude: ['password'],
    })

    return userProfile
  }

  /** 已发布的通知公告，供头部通知角标与列表使用 */
  async findNotices() {
    const userId = this.getCurrentUserId()
    const [notices, total] = await this.em.findAndCount(SysNoticeEntity, {
      status: { $eq: NoticeStatusEnum.NORMAL },
      isDelete: { $eq: YesOrNoEnum.NO },
    }, {
      limit: 10,
      orderBy: { createdAt: 'desc' },
    })
    const readIds = await this.getReadNoticeIds(userId)
    const unreadTotal = await this.countUnread(userId, readIds)

    return {
      total,
      unreadTotal,
      data: notices.map(notice => ({
        ...serialize(notice),
        isRead: readIds.has(notice.id),
      })),
    }
  }

  /** 收件箱分页，支持按标题、类型、已读状态筛选 */
  async findNoticePage(dto: FindCurrentUserNoticePageReqDto) {
    const userId = this.getCurrentUserId()
    const { page, pageSize, noticeTitle, noticeType, isRead } = dto
    const readIds = await this.getReadNoticeIds(userId)

    const [notices, total] = await this.em.findAndCount(SysNoticeEntity, {
      $and: [
        {
          status: { $eq: NoticeStatusEnum.NORMAL },
          isDelete: { $eq: YesOrNoEnum.NO },
        },
        {
          noticeTitle: noticeTitle
            ? { $like: `%${noticeTitle}%` }
            : {},
        },
        {
          noticeType: noticeType
            ? { $eq: noticeType }
            : {},
        },
        isRead === true
          ? {
              id: {
                $in: [...readIds],
              },
            }
          : isRead === false && readIds.size > 0
            ? {
                id: {
                  $nin: [...readIds],
                },
              }
            : {},
      ],
    }, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: { createdAt: 'desc' },
    })
    const unreadTotal = await this.countUnread(userId, readIds)

    return {
      page,
      pageSize,
      total,
      unreadTotal,
      data: notices.map(notice => ({
        ...serialize(notice),
        isRead: readIds.has(notice.id),
      })),
    }
  }

  /** 标记通知已读；all 为 true 时标记全部已发布公告 */
  async readNotices(dto: ReadCurrentUserNoticesReqDto) {
    const userId = this.getCurrentUserId()
    const notices = await this.em.find(SysNoticeEntity, {
      $and: [
        {
          status: { $eq: NoticeStatusEnum.NORMAL },
          isDelete: { $eq: YesOrNoEnum.NO },
        },
        dto.all
          ? {}
          : {
              id: { $in: dto.ids },
            },
      ],
    }, {
      fields: ['id'],
    })
    const readIds = await this.getReadNoticeIds(userId)
    const missing = notices.filter(notice => !readIds.has(notice.id))

    if (missing.length > 0) {
      await this.em.persist(missing.map(notice => this.em.create(SysNoticeReadEntity, {
        userId,
        noticeId: notice.id,
      }))).flush()
    }

    return {
      unreadTotal: await this.countUnread(userId),
    }
  }

  private getCurrentUserId() {
    return this.contextService.getCurrentUser().id
  }

  /** 当前用户已读的公告 ID 集合 */
  private async getReadNoticeIds(userId: string) {
    const records = await this.em.find(SysNoticeReadEntity, {
      userId: { $eq: userId },
    }, {
      fields: ['noticeId'],
    })

    return new Set(records.map(record => record.noticeId))
  }

  /** 未读公告数：已发布公告中排除当前用户已读记录 */
  private async countUnread(userId: string, readIds?: Set<string>) {
    const ids = readIds ?? await this.getReadNoticeIds(userId)

    return this.em.count(SysNoticeEntity, {
      status: { $eq: NoticeStatusEnum.NORMAL },
      isDelete: { $eq: YesOrNoEnum.NO },
      ...(ids.size > 0
        ? {
            id: {
              $nin: [...ids],
            },
          }
        : {}),
    })
  }

  /** 将 DTO 中的可编辑字段覆盖到当前用户记录后统一 flush */
  async updateProfile(data: UpdateCurrentUserProfileReqDto) {
    const currentUser = this.contextService.getCurrentUser()

    const oldRecord = await this.em.findOne(SysUserEntity, {
      id: { $eq: currentUser.id },
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    wrap(oldRecord).assign({ ...data })

    await this.em.flush()
  }

  /** 校验旧密码与历史密码复用策略，改密后同步记录密码变更历史 */
  async updatePassword(data: UpdateCurrentUserPasswordReqDto) {
    const currentUser = this.contextService.getCurrentUser()
    const { oldPassword, newPassword } = data

    const oldRecord = await this.em.findOne(SysUserEntity, {
      $and: [
        {
          id: { $eq: currentUser.id },
        },
        {
          userName: { $eq: currentUser.userName },
        },
      ],
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    const isMatch = await this.hashService.bcryptVerify({
      password: oldPassword,
      hash: oldRecord.password,
    })

    if (!isMatch) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.PASSWORD_NOT_MATCH_ERROR))
    }

    await this.passwordPolicyService.assertNotReused(oldRecord, newPassword)

    const oldPasswordHash = oldRecord.password
    const password = await this.hashService.bcryptCrypto(newPassword)

    // 历史密码裁剪、新历史写入与密码更新必须原子完成，任一步失败整体回滚
    await this.transactionHost.withTransaction(async () => {
      const em = this.transactionHost.tx
      const record = await em.findOne(SysUserEntity, {
        id: { $eq: oldRecord.id },
      })

      if (!record) {
        throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
      }

      wrap(record).assign({ password })
      await this.passwordPolicyService.recordPasswordChange(em, record, oldPasswordHash)

      await em.persist(record).flush()
    })
  }

  /** 仅校验密码是否正确，供锁屏解锁使用，不修改任何数据 */
  async verifyPassword(data: VerifyCurrentUserPasswordReqDto) {
    const currentUser = this.contextService.getCurrentUser()

    const oldRecord = await this.em.findOne(SysUserEntity, {
      id: { $eq: currentUser.id },
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    const isMatch = await this.hashService.bcryptVerify({
      password: data.password,
      hash: oldRecord.password,
    })

    if (!isMatch) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.PASSWORD_NOT_MATCH_ERROR))
    }
  }
}
