import { and, eq, inArray, ne } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relUserDept, relUserPost, relUserRole, sysDept, sysPost, sysRole, sysUser } from '~db/schema'
import { resolve } from '~server/container'
import { ErrorEnum } from '~server/core/constants/enums'
import { Database } from '~server/core/database'
import { XltAuth } from '~server/core/xlt'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { DataScopeService } from '~server/modules/auth/data-scope'
import { RequestContext } from '~server/modules/auth/request-context'
import { UserSnapshotService } from '~server/modules/auth/user-snapshot'
import { OperLogService } from '~server/modules/log/oper-log'
import { updateSystemUserReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 更新用户基本信息；roleIds/deptIds/postIds 为全量覆盖，邮箱变更需保证唯一 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemUserReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_USER_UPDATE),
    OperLogService.withOperLog({
      title: '用户管理',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'SystemUserController_update',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemUser_update',
      tags: ['SystemUser'],
      summary: '更新系统用户',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, userName, roleIds, deptIds, postIds, ...remainingFields } = await event.req.json()

    const [oldRecord] = await resolve(Database).client.select({ id: sysUser.id }).from(sysUser).where(and(
      eq(sysUser.id, id),
      eq(sysUser.userName, userName),
      eq(sysUser.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR),
      })
    }

    // 写操作必须按数据范围校验目标账号，且不能授予超出自身持有的角色
    const dataScope = resolve(DataScopeService)
    await dataScope.assertUserAccessible(id)
    await dataScope.assertRolesGrantable(roleIds)

    // 与 updateAvailable 保持一致：不允许通过编辑表单把当前登录用户改成停用，避免自锁
    if (resolve(RequestContext).requireCurrentUser().id === id && remainingFields.isAvailable === YesOrNoEnum.NO) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.USER_CANNOT_DISABLE_SELF_ERROR),
      })
    }

    if (remainingFields.email) {
      const [emailConflict] = await resolve(Database).client.select({ id: sysUser.id }).from(sysUser).where(and(
        ne(sysUser.id, id),
        eq(sysUser.email, remainingFields.email),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      )).limit(1)

      if (emailConflict) {
        throw new HTTPError({
          status: 400,
          message: ErrorEnum.label(ErrorEnum.ACCOUNT_OR_EMAIL_EXIST_ERROR),
        })
      }
    }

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
    const updateBy = resolve(RequestContext).requireCurrentUser().userName

    await resolve(Database).client.transaction(async (tx) => {
      await tx
        .update(sysUser)
        .set({
          ...remainingFields,
          updateBy,
        })
        .where(eq(sysUser.id, id))

      await tx.delete(relUserRole).where(eq(relUserRole.userId, id))
      await tx.delete(relUserDept).where(eq(relUserDept.userId, id))
      await tx.delete(relUserPost).where(eq(relUserPost.userId, id))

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

    // 停用后必须强制下线，否则已签发的令牌在 7 天有效期内仍可继续访问
    if (remainingFields.isAvailable === YesOrNoEnum.NO) {
      await resolve(XltAuth).instance.stpLogic.logoutByLoginId(id)
    }

    // 角色/部门为全量覆盖，快照里的权限与数据范围需要重建
    resolve(UserSnapshotService).invalidate(id)
  },
})
