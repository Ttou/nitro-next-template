import type { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm'
import type { Database } from '~db/database'
/**
 * 当前用户服务：个人信息读写、通知已读状态维护与密码修改。
 */
import type { FindCurrentUserNoticePageReqDto, ReadCurrentUserNoticesReqDto, UpdateCurrentUserPasswordReqDto, UpdateCurrentUserProfileReqDto, VerifyCurrentUserPasswordReqDto } from '~shared/dtos'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, count, desc, eq, inArray, like, notInArray } from 'drizzle-orm'
import { omit } from 'es-toolkit'
import { sysNotice, sysNoticeRead, sysUser } from '~db/schema'
import { HashService } from '~nestjs-modules/hash'
import { ErrorEnum } from '~server/enums'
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
    @InjectDrizzle() private db: Database,
    private transactionHost: TransactionHost<TransactionalAdapterDrizzleOrm<Database>>,
  ) {}

  /** 聚合用户、角色菜单与部门信息，附带密码是否已过期的标记 */
  async getInfo() {
    const currentUser = this.contextService.getCurrentUser()

    const userInfo = await this.db.query.sysUser.findFirst({
      where: { userName: currentUser.userName },
      columns: { password: false },
      with: {
        roles: {
          with: { menus: true },
        },
        depts: true,
      },
    })

    return {
      ...userInfo,
      passwordExpired: this.contextService.getCurrentUser().passwordExpired,
    }
  }

  /** 仅返回基础资料，不含角色与部门等关联数据 */
  async getProfile() {
    const currentUser = this.contextService.getCurrentUser()

    const [userProfile] = await this.db
      .select()
      .from(sysUser)
      .where(eq(sysUser.id, currentUser.id))
      .limit(1)

    return userProfile
      ? omit(userProfile, ['password'])
      : undefined
  }

  /** 已发布的通知公告，供头部通知角标与列表使用 */
  async findNotices() {
    const userId = this.getCurrentUserId()
    const published = and(
      eq(sysNotice.status, NoticeStatusEnum.NORMAL),
      eq(sysNotice.isDelete, YesOrNoEnum.NO),
    )

    const [notices, [totalRow]] = await Promise.all([
      this.db
        .select()
        .from(sysNotice)
        .where(published)
        .orderBy(desc(sysNotice.createdAt))
        .limit(10),
      this.db
        .select({
          value: count(),
        })
        .from(sysNotice)
        .where(published),
    ])
    const readIds = await this.getReadNoticeIds(userId)
    const unreadTotal = await this.countUnread(userId, readIds)

    return {
      total: totalRow?.value ?? 0,
      unreadTotal,
      data: notices.map(notice => ({
        ...notice,
        isRead: readIds.has(notice.id),
      })),
    }
  }

  /** 收件箱分页，支持按标题、类型、已读状态筛选 */
  async findNoticePage(dto: FindCurrentUserNoticePageReqDto) {
    const userId = this.getCurrentUserId()
    const { page, pageSize, noticeTitle, noticeType, isRead } = dto
    const readIds = await this.getReadNoticeIds(userId)

    const where = and(
      eq(sysNotice.status, NoticeStatusEnum.NORMAL),
      eq(sysNotice.isDelete, YesOrNoEnum.NO),
      noticeTitle
        ? like(sysNotice.noticeTitle, `%${noticeTitle}%`)
        : undefined,
      noticeType
        ? eq(sysNotice.noticeType, noticeType)
        : undefined,
      isRead === true
        ? inArray(sysNotice.id, [...readIds])
        : isRead === false && readIds.size > 0
          ? notInArray(sysNotice.id, [...readIds])
          : undefined,
    )

    const [notices, [totalRow]] = await Promise.all([
      this.db
        .select()
        .from(sysNotice)
        .where(where)
        .orderBy(desc(sysNotice.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db
        .select({
          value: count(),
        })
        .from(sysNotice)
        .where(where),
    ])
    const unreadTotal = await this.countUnread(userId, readIds)

    return {
      page,
      pageSize,
      total: totalRow?.value ?? 0,
      unreadTotal,
      data: notices.map(notice => ({
        ...notice,
        isRead: readIds.has(notice.id),
      })),
    }
  }

  /** 标记通知已读；all 为 true 时标记全部已发布公告 */
  async readNotices(dto: ReadCurrentUserNoticesReqDto) {
    const userId = this.getCurrentUserId()
    const notices = await this.db
      .select({ id: sysNotice.id })
      .from(sysNotice)
      .where(and(
        eq(sysNotice.status, NoticeStatusEnum.NORMAL),
        eq(sysNotice.isDelete, YesOrNoEnum.NO),
        dto.all
          ? undefined
          : inArray(sysNotice.id, dto.ids),
      ))
    const readIds = await this.getReadNoticeIds(userId)
    const missing = notices.filter(notice => !readIds.has(notice.id))

    if (missing.length > 0) {
      await this.db
        .insert(sysNoticeRead)
        .values(missing.map(notice => ({
          userId,
          noticeId: notice.id,
        })))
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
    const records = await this.db
      .select({ noticeId: sysNoticeRead.noticeId })
      .from(sysNoticeRead)
      .where(eq(sysNoticeRead.userId, userId))

    return new Set(records.map(record => record.noticeId))
  }

  /** 未读公告数：已发布公告中排除当前用户已读记录 */
  private async countUnread(userId: string, readIds?: Set<string>) {
    const ids = readIds ?? await this.getReadNoticeIds(userId)

    const [row] = await this.db
      .select({
        value: count(),
      })
      .from(sysNotice)
      .where(and(
        eq(sysNotice.status, NoticeStatusEnum.NORMAL),
        eq(sysNotice.isDelete, YesOrNoEnum.NO),
        ids.size > 0
          ? notInArray(sysNotice.id, [...ids])
          : undefined,
      ))

    return row?.value ?? 0
  }

  /** 将 DTO 中的可编辑字段覆盖到当前用户记录 */
  async updateProfile(data: UpdateCurrentUserProfileReqDto) {
    const currentUser = this.contextService.getCurrentUser()

    const [oldRecord] = await this.db
      .select({ id: sysUser.id })
      .from(sysUser)
      .where(eq(sysUser.id, currentUser.id))
      .limit(1)

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    await this.db
      .update(sysUser)
      .set({ ...data })
      .where(eq(sysUser.id, currentUser.id))
  }

  /** 校验旧密码与历史密码复用策略，改密后同步记录密码变更历史 */
  async updatePassword(data: UpdateCurrentUserPasswordReqDto) {
    const currentUser = this.contextService.getCurrentUser()
    const { oldPassword, newPassword } = data

    const [oldRecord] = await this.db
      .select()
      .from(sysUser)
      .where(and(
        eq(sysUser.id, currentUser.id),
        eq(sysUser.userName, currentUser.userName),
      ))
      .limit(1)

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
      const tx = this.transactionHost.tx

      await tx
        .update(sysUser)
        .set({
          password,
          passwordUpdatedAt: new Date(),
        })
        .where(eq(sysUser.id, oldRecord.id))

      await this.passwordPolicyService.recordPasswordChange(tx, oldRecord.id, oldPasswordHash)
    })
  }

  /** 仅校验密码是否正确，供锁屏解锁使用，不修改任何数据 */
  async verifyPassword(data: VerifyCurrentUserPasswordReqDto) {
    const currentUser = this.contextService.getCurrentUser()

    const [oldRecord] = await this.db
      .select({ password: sysUser.password })
      .from(sysUser)
      .where(eq(sysUser.id, currentUser.id))
      .limit(1)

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
