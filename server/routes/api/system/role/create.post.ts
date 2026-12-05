import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relRoleDept, sysDept, sysRole } from '~db/schema'
import { resolve } from '~server/container'
import { ErrorEnum } from '~server/core/constants/enums'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { RequestContext } from '~server/modules/auth/request-context'
import { OperLogService } from '~server/modules/log/oper-log'
import { createSystemRoleReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { generateId } from '~shared/utils'

/** 新建角色；未删除的 roleKey 已存在时抛错，deptIds 会解析为部门关联 */
export default defineValidatedHandler({
  validate: {
    body: createSystemRoleReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_ROLE_CREATE),
    OperLogService.withOperLog({
      title: '角色管理',
      businessType: OperLogBusinessTypeEnum.INSERT,
      method: 'SystemRoleController_create',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRole_create',
      tags: ['SystemRole'],
      summary: '创建系统角色',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { roleKey, deptIds, ...remainingFields } = await event.req.json()
    // 只和未删除的记录比对：唯一索引已含 is_delete，软删的同 key 角色不占用名额
    const [oldRecord] = await resolve(Database).client.select({ id: sysRole.id }).from(sysRole).where(and(
      eq(sysRole.isDelete, YesOrNoEnum.NO),
      eq(sysRole.roleKey, roleKey),
    )).limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.ROLE_EXIST_ERROR),
      })
    }

    // 过滤掉已软删除的部门，避免角色关联到无效数据
    const depts = await resolve(Database).client.select({ id: sysDept.id }).from(sysDept).where(and(
      inArray(sysDept.id, deptIds),
      eq(sysDept.isDelete, YesOrNoEnum.NO),
    ))
    const createBy = resolve(RequestContext).requireCurrentUser().userName

    await resolve(Database).client.transaction(async (tx) => {
      const id = generateId()
      await tx
        .insert(sysRole)
        .values({
          ...remainingFields,
          id,
          roleKey,
          isAvailable: remainingFields.isAvailable ?? YesOrNoEnum.YES,
          createBy,
        })

      if (depts.length > 0) {
        await tx
          .insert(relRoleDept)
          .values(depts.map(dept => ({ roleId: id, deptId: dept.id })))
      }
    })
  },
})
