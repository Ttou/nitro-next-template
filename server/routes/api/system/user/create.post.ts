import { and, eq, inArray, or } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relUserDept, relUserPost, relUserRole, sysDept, sysPost, sysRole, sysUser } from '~db/schema'
import { resolve } from '~server/container'
import { ErrorEnum } from '~server/core/constants/enums'
import { Database } from '~server/core/database'
import { LoggerService } from '~server/core/logger'
import { MailerService } from '~server/core/mailer'
import { bcryptCrypto } from '~server/lib/hash'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { RequestContext } from '~server/modules/auth/request-context'
import { OperLogService } from '~server/modules/log/oper-log'
import { MailDispatchService } from '~server/modules/mail/mail-dispatch'
import { createSystemUserReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { generateId } from '~shared/utils'

/** 新建用户：账号与邮箱需唯一，密码 bcrypt 后入库；有邮箱时异步投递开户通知 */
export default defineValidatedHandler({
  validate: {
    body: createSystemUserReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_USER_CREATE),
    OperLogService.withOperLog({
      title: '用户管理',
      businessType: OperLogBusinessTypeEnum.INSERT,
      method: 'SystemUserController_create',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemUser_create',
      tags: ['SystemUser'],
      summary: '创建系统用户',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { userName, email, roleIds, deptIds, postIds, ...remainingFields } = await event.req.json()

    // 只和未删除的记录比对：唯一索引已含 is_delete，软删的同名账号不占用名额
    const [oldRecord] = await resolve(Database).client.select({ id: sysUser.id }).from(sysUser).where(and(
      eq(sysUser.isDelete, YesOrNoEnum.NO),
      or(
        eq(sysUser.userName, userName),
        email
          ? eq(sysUser.email, email)
          : undefined,
      ),
    )).limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.ACCOUNT_OR_EMAIL_EXIST_ERROR),
      })
    }

    const password = await bcryptCrypto(remainingFields.password)
    const [roles, depts, posts] = await Promise.all([
      resolve(Database).client.select({ id: sysRole.id }).from(sysRole).where(and(
        inArray(sysRole.id, roleIds),
        eq(sysRole.isDelete, YesOrNoEnum.NO),
      )),
      resolve(Database).client.select({ id: sysDept.id }).from(sysDept).where(and(
        inArray(sysDept.id, deptIds),
        eq(sysDept.isDelete, YesOrNoEnum.NO),
      )),
      resolve(Database).client.select({ id: sysPost.id }).from(sysPost).where(and(
        inArray(sysPost.id, postIds),
        eq(sysPost.isDelete, YesOrNoEnum.NO),
      )),
    ])
    const id = generateId()
    const createBy = resolve(RequestContext).requireCurrentUser().userName

    await resolve(Database).client.transaction(async (tx) => {
      await tx
        .insert(sysUser)
        .values({
          ...remainingFields,
          id,
          userName,
          email,
          password,
          passwordUpdatedAt: new Date(),
          isAvailable: remainingFields.isAvailable ?? YesOrNoEnum.YES,
          isDelete: YesOrNoEnum.NO,
          createBy,
        })

      if (roles.length > 0) {
        await tx
          .insert(relUserRole)
          .values(roles.map(role => ({ userId: id, roleId: role.id })))
      }

      if (depts.length > 0) {
        await tx
          .insert(relUserDept)
          .values(depts.map(dept => ({ userId: id, deptId: dept.id })))
      }

      if (posts.length > 0) {
        await tx
          .insert(relUserPost)
          .values(posts.map(post => ({ userId: id, postId: post.id })))
      }
    })

    // 通知邮件失败不影响账号创建，错误留给日志排查
    if (email) {
      resolve(MailDispatchService).enqueue({
        mailType: 'userCreated',
        to: email,
        bizType: 'user',
        bizId: id,
        data: {
          userName: remainingFields.nickName || userName,
          loginUrl: `${resolve(MailerService).publicUrl}/login`,
        },
      }).catch(error => resolve(LoggerService).for('user-create').error(error))
    }
  },
})
