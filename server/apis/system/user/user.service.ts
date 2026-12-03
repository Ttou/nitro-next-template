import type { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm'
import type { Database } from '~db/database'
import type { CreateSystemUserReqDto, FindSystemUserPageReqDto, RemoveReqDto, ResetSystemUserPasswordReqDto, UpdateSystemUserAvailableReqDto, UpdateSystemUserReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemUserSerDto } from './user.excel'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable, Logger } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { StpLogic } from '@xlt-token/core'
import { and, count, eq, inArray, like, ne, or } from 'drizzle-orm'
import { relUserDept, relUserPost, relUserRole, sysDept, sysDictData, sysPost, sysRole, sysUser } from '~db/schema'
import { HashService } from '~nestjs-modules/hash'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ErrorEnum } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { MailService } from '~server/modules/mail'
import { PasswordPolicyService } from '~server/modules/password'
import { YesOrNoEnum } from '~shared/enums'
import { createImportFailure, generateId } from '~shared/utils'

/** db.transaction 回调内的事务句柄类型 */
type DbTransaction = Parameters<Parameters<Database['transaction']>[0]>[0]

/** 逗号分隔的标识列表，兼容中文逗号 */
function splitKeys(value?: string) {
  return (value ?? '')
    .split(/[,，]/)
    .map(item => item.trim())
    .filter(Boolean)
}

/**
 * 系统用户服务：账号的增删改查、角色/部门/岗位关联维护、密码重置与启停用，
 * 并支持 Excel 批量导入
 */
@Injectable()
export class SystemUserService {
  private readonly logger = new Logger(SystemUserService.name)

  constructor(
    @InjectDrizzle() private db: Database,
    private hashService: HashService,
    private contextService: ContextService,
    private stp: StpLogic,
    private mailService: MailService,
    private passwordPolicyService: PasswordPolicyService,
    private transactionHost: TransactionHost<TransactionalAdapterDrizzleOrm<Database>>,
  ) {}

  /**
   * 新建用户：账号与邮箱需唯一，密码 bcrypt 后入库；
   * 有邮箱时异步投递开户通知，邮件失败仅记日志不影响创建
   */
  async create(dto: CreateSystemUserReqDto) {
    const { userName, email, roleIds, deptIds, postIds, ...rest } = dto

    const [oldRecord] = await this.db
      .select({ id: sysUser.id })
      .from(sysUser)
      .where(or(
        eq(sysUser.userName, userName),
        email
          ? eq(sysUser.email, email)
          : undefined,
      ))
      .limit(1)

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ACCOUNT_OR_EMAIL_EXIST_ERROR))
    }

    const password = await this.hashService.bcryptCrypto(dto.password)
    const { roles, depts, posts } = await this.resolveRelations({ roleIds, deptIds, postIds })
    const id = generateId()
    const createBy = this.contextService.getCurrentUser().userName

    await this.db.transaction(async (tx) => {
      await tx
        .insert(sysUser)
        .values({
          ...rest,
          id,
          userName,
          email,
          isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
          isDelete: YesOrNoEnum.NO,
          password,
          passwordUpdatedAt: new Date(),
          createBy,
        })

      await this.insertUserRelations(tx, id, roles, depts, posts)
    })

    // 通知邮件失败不影响账号创建，错误留给日志排查
    if (email) {
      this.mailService.enqueue({
        mailType: 'userCreated',
        to: email,
        bizType: 'user',
        bizId: id,
        data: {
          userName: dto.nickName || userName,
          loginUrl: `${this.mailService.getPublicUrl()}/login`,
        },
      }).catch(error => this.logger.error(error))
    }
  }

  /** 分页查询用户，按当前登录人的数据权限过滤，并支持按部门筛选 */
  async findPage(dto: FindSystemUserPageReqDto) {
    const { page, pageSize, deptId, ...rest } = dto
    const dataScopeFilter = await this.contextService.getUserDataScopeFilter()

    const [data, [totalRow]] = await Promise.all([
      this.db.query.sysUser.findMany({
        where: {
          AND: [
            rest.userName
              ? {
                  userName: { like: `%${rest.userName}%` },
                }
              : {},
            rest.nickName
              ? {
                  nickName: { like: `%${rest.nickName}%` },
                }
              : {},
            rest.phone
              ? {
                  phone: { like: `%${rest.phone}%` },
                }
              : {},
            rest.email
              ? {
                  email: { like: `%${rest.email}%` },
                }
              : {},
            rest.sex
              ? {
                  sex: { eq: rest.sex },
                }
              : {},
            rest.isAvailable
              ? {
                  isAvailable: { eq: rest.isAvailable },
                }
              : {},
            { isDelete: YesOrNoEnum.NO },
            ...(dataScopeFilter
              ? [
                  { RAW: dataScopeFilter },
                ]
              : []),
            ...(deptId
              ? [
                  {
                    depts: {
                      id: { eq: deptId },
                    },
                  },
                ]
              : []),
          ],
        },
        columns: { password: false },
        with: { roles: true, depts: true, posts: true },
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
      this.db
        .select({
          value: count(),
        })
        .from(sysUser)
        .where(and(
          rest.userName
            ? like(sysUser.userName, `%${rest.userName}%`)
            : undefined,
          rest.nickName
            ? like(sysUser.nickName, `%${rest.nickName}%`)
            : undefined,
          rest.phone
            ? like(sysUser.phone, `%${rest.phone}%`)
            : undefined,
          rest.email
            ? like(sysUser.email, `%${rest.email}%`)
            : undefined,
          rest.sex
            ? eq(sysUser.sex, rest.sex)
            : undefined,
          rest.isAvailable
            ? eq(sysUser.isAvailable, rest.isAvailable)
            : undefined,
          eq(sysUser.isDelete, YesOrNoEnum.NO),
          dataScopeFilter ?? undefined,
          deptId
            ? inArray(sysUser.id, this.db
                .select({ userId: relUserDept.userId })
                .from(relUserDept)
                .where(eq(relUserDept.deptId, deptId)))
            : undefined,
        )),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  }

  /** 批量软删除用户（不做引用校验） */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.db
      .select({ id: sysUser.id })
      .from(sysUser)
      .where(inArray(sysUser.id, ids))

    if (oldRecords.length === 0) {
      return
    }

    await this.db
      .update(sysUser)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(inArray(sysUser.id, oldRecords.map(item => item.id)))
  }

  /** 更新用户基本信息；roleIds/deptIds/postIds 为全量覆盖，邮箱变更需保证唯一 */
  async update(dto: UpdateSystemUserReqDto) {
    const { id, userName, roleIds, deptIds, postIds, ...rest } = dto

    const [oldRecord] = await this.db
      .select({ id: sysUser.id })
      .from(sysUser)
      .where(and(
        eq(sysUser.id, id),
        eq(sysUser.userName, userName),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    if (rest.email) {
      const [emailConflict] = await this.db
        .select({ id: sysUser.id })
        .from(sysUser)
        .where(and(
          ne(sysUser.id, id),
          eq(sysUser.email, rest.email),
        ))
        .limit(1)

      if (emailConflict) {
        throw new BadRequestException(ErrorEnum.label(ErrorEnum.ACCOUNT_OR_EMAIL_EXIST_ERROR))
      }
    }

    const { roles, depts, posts } = await this.resolveRelations({ roleIds, deptIds, postIds })
    const updateBy = this.contextService.getCurrentUser().userName

    await this.db.transaction(async (tx) => {
      await tx
        .update(sysUser)
        .set({
          ...rest,
          updateBy,
        })
        .where(eq(sysUser.id, id))

      await tx.delete(relUserRole).where(eq(relUserRole.userId, id))
      await tx.delete(relUserDept).where(eq(relUserDept.userId, id))
      await tx.delete(relUserPost).where(eq(relUserPost.userId, id))

      await this.insertUserRelations(tx, id, roles, depts, posts)
    })
  }

  /** 批量解析角色/部门/岗位，自动过滤已软删除的数据 */
  private async resolveRelations(dto: { roleIds: string[], deptIds: string[], postIds: string[] }) {
    const [roles, depts, posts] = await Promise.all([
      this.db
        .select({ id: sysRole.id })
        .from(sysRole)
        .where(and(
          inArray(sysRole.id, dto.roleIds),
          eq(sysRole.isDelete, YesOrNoEnum.NO),
        )),
      this.db
        .select({ id: sysDept.id })
        .from(sysDept)
        .where(and(
          inArray(sysDept.id, dto.deptIds),
          eq(sysDept.isDelete, YesOrNoEnum.NO),
        )),
      this.db
        .select({ id: sysPost.id })
        .from(sysPost)
        .where(and(
          inArray(sysPost.id, dto.postIds),
          eq(sysPost.isDelete, YesOrNoEnum.NO),
        )),
    ])

    return { roles, depts, posts }
  }

  /** 在同一事务内写入用户的三类关联关系 */
  private async insertUserRelations(tx: DbTransaction, userId: string, roles: { id: string }[], depts: { id: string }[], posts: { id: string }[]) {
    if (roles.length > 0) {
      await tx
        .insert(relUserRole)
        .values(roles.map(role => ({ userId, roleId: role.id })))
    }

    if (depts.length > 0) {
      await tx
        .insert(relUserDept)
        .values(depts.map(dept => ({ userId, deptId: dept.id })))
    }

    if (posts.length > 0) {
      await tx
        .insert(relUserPost)
        .values(posts.map(post => ({ userId, postId: post.id })))
    }
  }

  /**
   * 管理员重置用户密码
   *
   * 不需要旧密码，服务端重新 bcrypt 后写入；非本人操作时踢掉旧会话
   */
  async resetPassword(dto: ResetSystemUserPasswordReqDto) {
    const { id, password } = dto

    const [oldRecord] = await this.db
      .select()
      .from(sysUser)
      .where(and(
        eq(sysUser.id, id),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    await this.passwordPolicyService.assertNotReused(oldRecord, password)

    const oldPasswordHash = oldRecord.password
    const hashedPassword = await this.hashService.bcryptCrypto(password)
    const updateBy = this.contextService.getCurrentUser().userName

    // 历史密码裁剪、新历史写入与密码更新必须原子完成，任一步失败整体回滚
    await this.transactionHost.withTransaction(async () => {
      const tx = this.transactionHost.tx

      await tx
        .update(sysUser)
        .set({
          password: hashedPassword,
          passwordUpdatedAt: new Date(),
          updateBy,
        })
        .where(and(
          eq(sysUser.id, id),
          eq(sysUser.isDelete, YesOrNoEnum.NO),
        ))

      await this.passwordPolicyService.recordPasswordChange(tx, id, oldPasswordHash)
    })

    if (this.contextService.getCurrentUser().id !== id) {
      await this.stp.logoutByLoginId(id)
    }
  }

  /**
   * 启用/禁用用户
   *
   * 禁用后强制下线，避免已签发的 token 在有效期内继续访问
   */
  async updateAvailable(dto: UpdateSystemUserAvailableReqDto) {
    const { id, isAvailable } = dto

    const [oldRecord] = await this.db
      .select({ id: sysUser.id })
      .from(sysUser)
      .where(and(
        eq(sysUser.id, id),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    if (this.contextService.getCurrentUser().id === id && isAvailable === YesOrNoEnum.NO) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_CANNOT_DISABLE_SELF_ERROR))
    }

    await this.db
      .update(sysUser)
      .set({
        isAvailable,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(eq(sysUser.id, id))

    if (isAvailable === YesOrNoEnum.NO) {
      await this.stp.logoutByLoginId(id)
    }
  }

  /**
   * 逐行导入用户：账号冲突或关联的角色/部门/岗位标识不存在时跳过该行；
   * 统一使用系统初始密码，性别按字典标签反查字典值
   *
   * @returns success 成功条数、fail 失败条数、items 失败行定位信息
   */
  async importTemplate(data: ImportSystemUserSerDto[]) {
    let fail = 0
    const items: ImportFailureRow[] = []
    const initPassword = await this.contextService.getInitPassword()
    const password = await this.hashService.bcryptCrypto(initPassword)
    const [roles, depts, posts] = await Promise.all([
      this.db
        .select()
        .from(sysRole)
        .where(eq(sysRole.isDelete, YesOrNoEnum.NO)),
      this.db
        .select()
        .from(sysDept)
        .where(eq(sysDept.isDelete, YesOrNoEnum.NO)),
      this.db
        .select()
        .from(sysPost)
        .where(eq(sysPost.isDelete, YesOrNoEnum.NO)),
    ])
    const roleMap = new Map(roles.map(item => [item.roleKey, item]))
    const deptMap = new Map(depts.map(item => [item.deptKey, item]))
    const postMap = new Map(posts.map(item => [item.postKey, item]))
    const createBy = this.contextService.getCurrentUser().userName

    for (const [index, item] of data.entries()) {
      const [oldRecord] = await this.db
        .select({ id: sysUser.id })
        .from(sysUser)
        .where(eq(sysUser.userName, item.userName))
        .limit(1)

      if (oldRecord) {
        items.push(createImportFailure(index, '账号已存在', item))
        fail++
        continue
      }

      const roleKeys = splitKeys(item.roleKeys)
      const deptKeys = splitKeys(item.deptKeys)
      const postKeys = splitKeys(item.postKeys)
      const missing = [
        ...roleKeys.filter(key => !roleMap.has(key)),
        ...deptKeys.filter(key => !deptMap.has(key)),
        ...postKeys.filter(key => !postMap.has(key)),
      ]

      if (missing.length > 0) {
        items.push(createImportFailure(index, `关联的角色/部门/岗位不存在：${missing.join('、')}`, item))
        fail++
        continue
      }

      const [sexDict] = await this.db
        .select({ dictValue: sysDictData.dictValue })
        .from(sysDictData)
        .where(and(
          eq(sysDictData.dictType, 'sys.user.sex'),
          eq(sysDictData.dictLabel, item.sex),
          eq(sysDictData.isDelete, YesOrNoEnum.NO),
        ))
        .limit(1)

      const id = generateId()

      try {
        // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.db.transaction(async (tx) => {
          await tx
            .insert(sysUser)
            .values({
              id,
              userName: item.userName,
              nickName: item.nickName,
              phone: item.phone,
              email: item.email,
              sex: sexDict?.dictValue,
              remark: item.remark,
              password,
              passwordUpdatedAt: new Date(),
              isDelete: YesOrNoEnum.NO,
              isAvailable: YesOrNoEnum.YES,
              createBy,
            })

          await this.insertUserRelations(
            tx,
            id,
            roleKeys.map(key => roleMap.get(key)!),
            deptKeys.map(key => deptMap.get(key)!),
            postKeys.map(key => postMap.get(key)!),
          )
        })
      }
      catch (error) {
        items.push(createImportFailure(
          index,
          getUniqueConstraintMessage(error) ?? (error instanceof Error
            ? error.message
            : '写入失败'),
          item,
        ))
        fail++
      }
    }

    return {
      success: data.length - fail,
      fail,
      items,
    }
  }
}
