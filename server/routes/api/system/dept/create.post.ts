import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDept } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { DataScopeService } from '~server/container/modules/auth/data-scope'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { createSystemDeptReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 新建部门；未删除的 deptKey 已存在时抛错 */
export default defineValidatedHandler({
  validate: {
    body: createSystemDeptReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DEPT_CREATE),
    OperLogService.operLog({
      title: '部门管理',
      businessType: OperLogBusinessTypeEnum.INSERT,
      method: 'SystemDeptController_create',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDept_create',
      tags: ['SystemDept'],
      summary: '创建部门',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const dto = await event.req.json()
    // 只和未删除的记录比对：唯一索引已含 is_delete，软删的同 key 部门不占用名额
    const [oldRecord] = await resolve(Database).client.select({ id: sysDept.id }).from(sysDept).where(and(
      eq(sysDept.isDelete, YesOrNoEnum.NO),
      eq(sysDept.deptKey, dto.deptKey),
    )).limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.DEPT_EXIST_ERROR),
      })
    }

    await resolve(Database).client.insert(sysDept).values({
      ...dto,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
      createBy: resolve(RequestContext).requireCurrentUser().userName,
    })

    // 部门树结构变化，数据范围缓存立即失效
    resolve(DataScopeService).invalidateDeptTree()
  },
})
